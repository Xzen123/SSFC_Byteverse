"""
ML Service — Predict Router (SSFC Enhanced)
Full 9-layer pipeline:
  L1: GDELT + Google News + X/Twitter + StockTwits + Reddit + Yahoo ingestion
  L2: Ultimatum detection + entity extraction + enhanced sentiment
  L3: Credibility engine
  L4: Granger causality
  L5: XGBoost + RF + LightGBM ensemble (v6) with Isotonic calibration
  L6: Bot reaction detection
  L7: SHAP explainability
  L8: Confidence Fusion Index
  L9: Sector predictions endpoint
"""

import asyncio
import threading
import os
from datetime import datetime, timezone
import numpy as np
from fastapi import APIRouter, HTTPException, BackgroundTasks
from pydantic import BaseModel, Field
from typing import List, Dict, Optional


def _sanitize(obj):
    """
    Recursively convert numpy scalar types to native Python types so that
    FastAPI's jsonable_encoder never encounters a numpy.int64 / float64 / bool_.
    This is the single fix for the 500 error.
    """
    if isinstance(obj, dict):
        return {k: _sanitize(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_sanitize(v) for v in obj]
    if isinstance(obj, np.integer):
        return int(obj)
    if isinstance(obj, np.floating):
        return float(obj)
    if isinstance(obj, np.bool_):
        return bool(obj)
    if isinstance(obj, np.ndarray):
        return obj.tolist()
    return obj

from services.stock_fetcher import fetch_stock_data
from services.news_fetcher import fetch_news_posts
from services.google_news_fetcher import fetch_google_news
from services.stocktwits_fetcher import fetch_stocktwits
from services.reddit_fetcher import fetch_reddit_posts
from services.yahoo_news_fetcher import fetch_yahoo_finance_news
from services.x_twitter_fetcher import fetch_twitter_posts          # ← L1 X/Twitter (snscrape)
from services.authority_filter import filter_authority_posts, get_dynamic_credibility
from services.sentiment import batch_analyze
from services.fundamentals_scorer import score_fundamentals
from services.prediction_engine import run_prediction
from services.ultimatum_detector import batch_detect as batch_detect_ultimatums
from services.entity_extractor import batch_extract as batch_extract_entities, SECTOR_KEYWORDS
from services.ml_model import is_model_trained, load_models, train_models, force_retrain, _models_trained
from services.trust_tracker import record_prediction_session, get_all_stats

router = APIRouter()


class PredictRequest(BaseModel):
    ticker: str = Field(..., description="Stock ticker symbol (e.g., AAPL)")
    posts: Optional[List[Dict]] = Field(None, description="Pre-fetched posts (optional)")
    price_history: Optional[List[Dict]] = Field(None, description="Pre-fetched price data (optional)")


@router.post("")
async def predict_stock(request: PredictRequest, background_tasks: BackgroundTasks):
    """
    Run the full SSFC 9-layer prediction pipeline for a ticker.

    Steps:
      1. Fetch stock price + fundamentals (yfinance)
      2. Fetch news (GDELT + Google News, parallel)
      3. Enhanced sentiment (FinBERT/VADER + risk tier + noise filter)
      4. Authority filtering + credibility scoring
      5. Ultimatum detection (Layer 2)
      6. Entity extraction (Layer 2)
      7. Granger causality (Layer 4)
      8. Bot reaction detection (Layer 6)
      9. XGBoost/formula prediction with 18-feature vector (Layer 5)
      10. SHAP explainability (Layer 7)
      11. Confidence Fusion Index (Layer 8)
      12. Return full response
    """
    ticker = request.ticker.upper().strip()

    # Allow: letters, digits, dots (NSE/BSE suffix .NS/.BO), hyphens
    # Examples: AAPL, RELIANCE.NS, HDFCBANK.NS, BRK-B, NIFTYBEES.NS (max 15 chars)
    import re as _re
    if not ticker or len(ticker) > 15 or not _re.match(r'^[A-Z0-9][A-Z0-9.\-]{0,14}$', ticker):
        raise HTTPException(status_code=400, detail="Invalid ticker symbol")

    # ── 1. Stock data + fundamentals ───────────────────────────────────────────
    if request.price_history:
        price_history = request.price_history
        stock_info = {"name": ticker, "sector": "N/A"}
    else:
        stock_data = fetch_stock_data(ticker, period="5d", interval="1h")
        price_history = stock_data.get("price_history", [])
        stock_info = stock_data.get("info", {"name": ticker})

    if not price_history:
        raise HTTPException(status_code=404, detail=f"No price data for ticker: {ticker}")

    fundamentals = score_fundamentals(stock_info)

    # ── 2. Fetch news from ALL 5 sources in parallel ──────────────────────────
    if request.posts:
        raw_posts = request.posts
    else:
        company_name = stock_info.get("name", ticker)
        loop = asyncio.get_running_loop()  # get_event_loop() deprecated in Python 3.10+

        # All 6 sources run concurrently — any one timing out won't block the others
        (
            gdelt_posts,
            gnews_posts,
            stocktwits_posts,
            reddit_posts,
            yahoo_posts,
            twitter_posts,
        ) = await asyncio.gather(
            loop.run_in_executor(None, fetch_news_posts,         ticker, company_name, 30),
            loop.run_in_executor(None, fetch_google_news,        ticker, company_name, 30),
            loop.run_in_executor(None, fetch_stocktwits,         ticker, 30),
            loop.run_in_executor(None, fetch_reddit_posts,       ticker, 20),
            loop.run_in_executor(None, fetch_yahoo_finance_news, ticker, 20),
            loop.run_in_executor(None, fetch_twitter_posts,      ticker, company_name, 25),  # ← Alt-News (Finviz+SA+Benzinga)
        )

        # Deduplicate across all sources by title prefix
        seen_titles: set = set()
        raw_posts = []
        for p in gdelt_posts + gnews_posts + stocktwits_posts + reddit_posts + yahoo_posts + twitter_posts:
            title = p.get("text", "").strip().lower()[:80]
            if title and title not in seen_titles:
                seen_titles.add(title)
                raw_posts.append(p)

        print(
            f"[Predict] {ticker}: "
            f"{len(gdelt_posts)} GDELT + {len(gnews_posts)} GNews + "
            f"{len(stocktwits_posts)} StockTwits + {len(reddit_posts)} Reddit + "
            f"{len(yahoo_posts)} Yahoo + {len(twitter_posts)} Alt-News "
            f"= {len(raw_posts)} unique"
        )

    # ── 3. Enhanced sentiment analysis ─────────────────────────────────────────
    posts_with_sentiment = (
        batch_analyze(raw_posts)
        if not any("sentiment" in p for p in raw_posts)
        else raw_posts
    )

    # ── 4. Authority filtering (credibility metadata only) ───────────────────────
    # Every post gets a baseline authority dict; real authority posts get enriched.
    authority_tagged = filter_authority_posts(posts_with_sentiment, ticker)
    authority_by_title = {
        p.get("text", "")[:80].lower(): p.get("authority")
        for p in authority_tagged
        if p.get("authority")
    }

    for p in posts_with_sentiment:
        if not p.get("authority"):
            title_key = p.get("text", "")[:80].lower()
            auth_meta = authority_by_title.get(title_key)
            if auth_meta:
                p["authority"] = auth_meta
            else:
                # Apply dynamic credibility — incorporates TrustTracker adjustment
                dyn_cred = get_dynamic_credibility(p)
                p["authority"] = {
                    "type": p.get("platform", "news"),
                    "name": p.get("source", "News"),
                    "company": "N/A",
                    "tickers": [ticker],
                    "credibility_score": dyn_cred,
                    "match_method": "news_baseline",
                }

    # ── 5. Ultimatum detection + entity extraction on ALL posts ──────────────────
    enriched_posts = batch_detect_ultimatums(posts_with_sentiment)
    enriched_posts = batch_extract_entities(enriched_posts)

    print(f"[Predict] {ticker}: {len(enriched_posts)} posts → run_prediction")

    # ── 6–11. Full SSFC pipeline (all enriched posts) ────────────────────────────
    result = run_prediction(
        posts=enriched_posts,
        price_history=price_history,
        ticker=ticker,
        fundamentals=fundamentals,
    )

    result["stock_info"]   = stock_info
    result["current_price"] = price_history[-1]["close"] if price_history else 0

    # ── Expose scored posts for frontend detail view ─────────────────────────
    # Trim to 50, sorted by abs(composite_score) desc so frontend shows most impactful first
    def _post_score(p):
        return abs(p.get("sentiment", {}).get("composite_score", 0))

    result["scored_posts"] = sorted(
        [
            {
                "text":        p.get("text", "")[:400],
                "source":      p.get("source", ""),
                "platform":    p.get("platform", "news"),
                "published_at": p.get("published_at") or p.get("timestamp"),
                "timestamp":   p.get("published_at") or p.get("timestamp"),
                "url":         p.get("url") or p.get("link", ""),
                "author":      p.get("author", ""),
                "credibility_hint": p.get("credibility_hint", 0.45),
                "time_decay":  p.get("time_decay"),
                "bot_flag":    p.get("bot_flag", False),

                # Sentiment breakdown
                "sentiment": {
                    "composite_score": p.get("sentiment", {}).get("composite_score", 0),
                    "label":           p.get("sentiment", {}).get("label", "NEUTRAL"),
                    "finbert_score":   p.get("sentiment", {}).get("finbert_score"),
                    "vader_score":     p.get("sentiment", {}).get("vader_score"),
                    "lexicon_score":   p.get("sentiment", {}).get("lexicon_score"),
                    "ultimatum_score": p.get("sentiment", {}).get("ultimatum_score", 0),
                    "risk_tier":       p.get("sentiment", {}).get("risk_tier", "LOW"),
                },

                # Authority metadata
                "authority": p.get("authority"),

                # Entity data (countries, sectors)
                "entities": {
                    "countries": (p.get("entities") or {}).get("countries", []),
                    "sectors":   (p.get("entities") or {}).get("sectors", []),
                    "tickers":   (p.get("entities") or {}).get("tickers", []),
                    "entity_count": (p.get("entities") or {}).get("entity_count", 0),
                },

                # Ultimatum flag (supports both ultimatum_detected/ultimatum_score and detected/score)
                "ultimatum": {
                    "detected": (p.get("ultimatum") or {}).get(
                        "ultimatum_detected", (p.get("ultimatum") or {}).get("detected", False)
                    ),
                    "score": (p.get("ultimatum") or {}).get(
                        "ultimatum_score", (p.get("ultimatum") or {}).get("score", 0)
                    ),
                },
            }
            for p in enriched_posts
            if p.get("sentiment")
        ],
        key=_post_score,
        reverse=True,
    )[:50]

    if not is_model_trained():
        t = threading.Thread(target=_run_train_thread, args=(False,), daemon=False)
        t.start()

    # ── L3: Record session in TrustTracker (async, non-blocking) ────────────────
    # Update per-source correlation stats so future predictions use better scores
    causality_sig = result.get("causality", {}).get("significant", False)
    t_trust = threading.Thread(
        target=record_prediction_session,
        args=(enriched_posts, causality_sig),
        daemon=True,
    )
    t_trust.start()

    return _sanitize(result)


# ── Sector predictions cache (30-min TTL, avoids hammering GDELT) ─────────────
_SECTOR_CACHE: dict = {"data": None, "expires_at": 0.0}
_SECTOR_CACHE_TTL = 30 * 60  # 30 minutes

SECTOR_CONFIG = [
    {"sector": "Defense Stocks", "color": "#ef4444", "tickers": ["LMT", "RTX", "NOC"],
     "gnews_query": "defense military weapons NATO arms deal",
     "ticker_query": "LMT", "beta": 1.3},
    {"sector": "Oil / Energy",   "color": "#f97316", "tickers": ["XOM", "CVX", "COP"],
     "gnews_query": "oil OPEC crude energy prices",
     "ticker_query": "XOM", "beta": 1.1},
    {"sector": "Gold (XAU)",     "color": "#eab308", "tickers": ["GLD", "GOLD"],
     "gnews_query": "gold bullion safe haven inflation precious metals",
     "ticker_query": "GLD", "beta": 0.6},
    {"sector": "Crypto (BTC)",   "color": "#a855f7", "tickers": ["BTC-USD", "COIN"],
     "gnews_query": "bitcoin crypto blockchain regulation price",
     "ticker_query": "BTC-USD", "beta": 2.2},
    {"sector": "S&P 500",        "color": "#22c55e", "tickers": ["SPY", "VOO"],
     "gnews_query": "S&P 500 stock market US economy earnings",
     "ticker_query": "SPY", "beta": 1.0},
    {"sector": "USD/JPY",        "color": "#6b7280", "tickers": ["JPY=X"],
     "gnews_query": "dollar yen Federal Reserve BOJ interest rate forex",
     "ticker_query": "JPY", "beta": 0.8},
]


def _fetch_sector_gnews(gnews_query: str, max_results: int = 12) -> list:
    """Fetch via Google News RSS — no rate limit, no API key."""
    try:
        from services.google_news_fetcher import fetch_google_news
        # Use the query directly as the ticker-like term
        articles = fetch_google_news(gnews_query.split()[0], gnews_query, max_results)
        return articles
    except Exception as e:
        print(f"[Sectors] Google News fetch error: {e}")
        return []


def _compute_sector_entry(cfg: dict, posts: list) -> dict:
    """Run sentiment pipeline and compute % estimates for one sector."""
    from services.sentiment import batch_analyze
    from services.ultimatum_detector import get_aggregate_ultimatum_score

    def fmt(v):
        return f"{'+' if v >= 0 else ''}{v:.1f}%"

    if not posts:
        return {
            "sector": cfg["sector"], "color": cfg["color"], "tickers": cfg["tickers"],
            "1h": "0.0%", "4h": "0.0%", "24h": "0.0%",
            "conf": 38, "trend": "STABLE",
            "sentiment_score": 0.0,
            "risk_level": "LOW",
            "beta": cfg["beta"],
            "posts_analyzed": 0,
        }

    posts_with_sent = batch_analyze(posts)
    scores = [p["sentiment"]["composite_score"] for p in posts_with_sent if p.get("sentiment")]

    if not scores:
        avg_sent, conf = 0.0, 38
    else:
        avg_sent = sum(scores) / len(scores)
        positive  = sum(1 for s in scores if s > 0.05)
        negative  = sum(1 for s in scores if s < -0.05)
        dominant  = max(positive, negative)
        agreement = dominant / len(scores)
        conf = int(min(92, 40 + agreement * 52 + min(len(scores), 15) * 0.8))

    ult = get_aggregate_ultimatum_score(posts_with_sent)
    max_ult = ult.get("max_score", 0)
    ult_boost = 1.0 + max_ult * 0.5
    beta = cfg["beta"]

    raw_1h  = avg_sent * beta * 100 * 0.20 * ult_boost
    raw_4h  = avg_sent * beta * 100 * 0.50 * ult_boost
    raw_24h = avg_sent * beta * 100 * 1.20 * ult_boost
    trend = "UP" if raw_24h > 0.1 else ("DOWN" if raw_24h < -0.1 else "STABLE")

    if max_ult >= 0.7 or abs(raw_24h) >= 4.0:
        risk_level = "CRITICAL"
    elif max_ult >= 0.45 or abs(raw_24h) >= 2.0:
        risk_level = "HIGH"
    elif abs(raw_24h) >= 0.8:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    return {
        "sector": cfg["sector"], "color": cfg["color"], "tickers": cfg["tickers"],
        "1h": fmt(raw_1h), "4h": fmt(raw_4h), "24h": fmt(raw_24h),
        "conf": conf, "trend": trend,
        "sentiment_score": round(avg_sent, 4),
        "risk_level": risk_level,
        "beta": beta,
        "posts_analyzed": len(scores),
    }


@router.get("/sectors")
async def sector_predictions():
    """
    Return 24h sector predictions driven by live Google News sentiment.
    Results are cached for 30 minutes to prevent rate-limit hammering.
    Google News RSS is used as primary source (no API key, no rate limit).
    """
    import time
    import datetime
    import asyncio

    # ── Serve from cache if still fresh ─────────────────────────────────────
    now = time.time()
    if _SECTOR_CACHE["data"] and now < _SECTOR_CACHE["expires_at"]:
        cached = _SECTOR_CACHE["data"]
        print(f"[Sectors] Serving from cache (expires in {int(_SECTOR_CACHE['expires_at'] - now)}s)")
        return {**cached, "cached": True}

    # ── Build fresh data ─────────────────────────────────────────────────────
    print("[Sectors] Refreshing sector predictions from Google News...")
    results = []
    loop = asyncio.get_running_loop()  # get_event_loop() deprecated in Python 3.10+

    for i, cfg in enumerate(SECTOR_CONFIG):
        try:
            # Primary: Google News RSS (no rate limit)
            posts = await loop.run_in_executor(
                None, _fetch_sector_gnews, cfg["gnews_query"], 12
            )

            # If Google News returned nothing, try a small GDELT call
            if not posts:
                try:
                    from services.news_fetcher import fetch_news_posts
                    posts = await loop.run_in_executor(
                        None, fetch_news_posts, cfg["ticker_query"], "", 8
                    )
                except Exception:
                    posts = []

            entry = _compute_sector_entry(cfg, posts)
            results.append(entry)
            print(f"[Sectors] {cfg['sector']}: {len(posts)} posts → {entry['24h']} ({entry['conf']}%)")

            # Stagger requests to be a good API citizen (0.3s gap)
            if i < len(SECTOR_CONFIG) - 1:
                await asyncio.sleep(0.3)

        except Exception as e:
            print(f"[Sectors] Error for {cfg['sector']}: {e}")
            results.append({
                "sector": cfg["sector"], "color": cfg["color"], "tickers": cfg["tickers"],
                "1h": "0.0%", "4h": "0.0%", "24h": "0.0%",
                "conf": 35, "trend": "STABLE",
                "sentiment_score": 0.0,
                "risk_level": "LOW",
                "beta": cfg["beta"],
                "posts_analyzed": 0,
            })

    payload = {
        "title": "24h Sector Predictions (Live · SSFC Engine)",
        "sectors": results,
        "generated_at": datetime.datetime.now(timezone.utc).isoformat(),
        "source": "ssfc_gnews_sentiment",
        "cache_ttl_seconds": _SECTOR_CACHE_TTL,
    }

    # ── Store in cache ────────────────────────────────────────────────────────
    _SECTOR_CACHE["data"] = payload
    _SECTOR_CACHE["expires_at"] = now + _SECTOR_CACHE_TTL

    return payload




@router.get("/model-status")
async def model_status():
    """Check XGBoost+RF+LightGBM ensemble model status."""
    trained = is_model_trained()
    from services.ml_model import _rf_models, _lgb_models, _calibrators, is_low_memory_mode
    rf_loaded = len(_rf_models)
    lgb_loaded = len(_lgb_models)
    cal_loaded = len(_calibrators)
    low_mem = is_low_memory_mode()
    if trained and rf_loaded > 0 and lgb_loaded > 0:
        model_type = "xgb_rf_lgb_v7_calibrated"
    elif trained and lgb_loaded > 0:
        model_type = "xgb_lgb_v7_calibrated"
    elif trained:
        model_type = "xgb_rf_v7" if rf_loaded > 0 else "xgb_v7"
    else:
        model_type = "weighted_formula"
    return {
        "model_trained": trained,
        "model_type": model_type,
        "features": 36,
        "timeframes": ["1h", "4h", "24h"],
        "layers_active": ["L1", "L2", "L3", "L4", "L5", "L6", "L7", "L8", "L9"],
        "training_version": "v7",
        "rf_models_loaded": rf_loaded,
        "lgb_models_loaded": lgb_loaded,
        "calibrators_loaded": cal_loaded,
        "low_memory_mode": low_mem,
        "status": "ready" if trained else "training_pending",
        "data_sources": ["GDELT", "Google News", "X/Twitter", "StockTwits", "Reddit", "Yahoo"],
        "note": (
            "v7 lite: XGB+LGB ensemble + Isotonic calibration + native TreeSHAP (<512 MB RAM)"
            if low_mem
            else "v7: XGB+RF+LGB ensemble + Isotonic calibration + 36 engineered features"
        ),
        "sentiment_model": "finbert_vader_lexicon",
        "model_version":    "v7",
        "trained_tickers":  38,
    }


@router.get("/trust-stats")
async def trust_stats():
    """
    Return per-source trust stats collected by the TrustTracker (L3).
    Shows how each news/social source has historically correlated with
    significant price moves (Granger causality).
    """
    stats = get_all_stats()
    enriched = []
    from services.trust_tracker import get_trust_adjustment
    for source, data in sorted(stats.items(), key=lambda x: -x[1].get("total_appearances", 0)):
        appearances = data.get("total_appearances", 0)
        correlated  = data.get("correlated_moves", 0)
        enriched.append({
            "source":            source,
            "total_appearances": appearances,
            "correlated_moves":  correlated,
            "correlation_rate":  round(correlated / max(appearances, 1), 3),
            "avg_engagement":    round(data.get("total_engagement", 0.0), 1),
            "trust_adjustment":  get_trust_adjustment(source),
            "last_seen":         data.get("last_seen", ""),
        })
    return {
        "source_count": len(enriched),
        "sources": enriched[:100],   # top 100 by appearance count
        "note": "trust_adjustment is the \u00b10.10 credibility modifier applied at inference",
    }



# ── Status file (survives server restarts) ────────────────────────────────────────
_STATUS_FILE = os.path.join(
    os.path.dirname(__file__), "..", "data", "models", "retrain_status.json"
)

def _write_status(state: str, detail: str = ""):
    import json as _json
    from datetime import datetime as _dt, timezone as _tz
    try:
        os.makedirs(os.path.dirname(_STATUS_FILE), exist_ok=True)
        with open(_STATUS_FILE, "w") as f:
            _json.dump({
                "state":      state,
                "detail":     detail,
                "updated_at": _dt.now(_tz.utc).isoformat(),
            }, f)
    except Exception:
        pass

def _read_status() -> dict:
    import json as _json
    try:
        with open(_STATUS_FILE) as f:
            return _json.load(f)
    except Exception:
        return {}


# ── Thread-safe train runner ───────────────────────────────────────────────────
# daemon=False → thread keeps running even when the server process receives
# SIGINT (Ctrl+C). Models will be saved to disk before the thread exits.
_retrain_lock = threading.Lock()

def _run_train_thread(force: bool = False):
    """Runs in a daemon=False thread — survives server shutdown."""
    if not _retrain_lock.acquire(blocking=False):
        print("[MLModel] Retrain already in progress — skipping")
        return
    try:
        _write_status("running", "Training v7 models on 38 tickers (US+NSE+global) × 2yr data | 36 features...")
        ok = force_retrain() if force else train_models()
        if ok:
            _write_status("complete", "v7 models trained and saved. 36 features, ATR thresholds.")
            # Invalidate SHAP cache so next request uses freshly trained models
            from services.explainability import invalidate_shap_cache
            invalidate_shap_cache()
        else:
            _write_status("failed", "Training returned False — check logs.")
    except Exception as e:
        _write_status("error", str(e))
        print(f"[MLModel] Thread exception: {e}")
    finally:
        _retrain_lock.release()



@router.get("/retrain-status")
async def retrain_status():
    """Return latest background training/retraining status persisted on disk."""
    status = _read_status()
    return status or {"state": "idle", "detail": "No training job recorded."}


@router.post("/train")
async def trigger_training():
    """Manually trigger v7 model training in a persistent background thread."""
    t = threading.Thread(target=_run_train_thread, args=(False,), daemon=False)
    t.start()
    return {"message": "v7 training started (XGB+RF+LGB | Isotonic calibration | 38 tickers).",
            "training_version": "v7",
            "features": 36,
            "status_url": "/predict/model-status"}


@router.post("/retrain")
async def force_retrain_endpoint():
    """
    Force-delete existing models and retrain v7 from scratch.
    Runs in a daemon=False thread — NOT cancelled on server shutdown.
    """
    t = threading.Thread(target=_run_train_thread, args=(True,), daemon=False)
    t.start()
    return {
        "message": "Stale models deleted. v7 retrain started in persistent background thread.",
        "note":    "Training survives server shutdown — models saved on disk when complete.",
        "training_version": "v7",
        "universe": "38 tickers (US+NSE+global) × 2yr hourly | 36 features | ATR thresholds | Isotonic calibration",
        "status_url": "/predict/model-status",
    }
