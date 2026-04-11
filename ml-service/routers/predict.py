"""
ML Service — Predict Router (Enhanced)
Runs the full prediction pipeline:
  GDELT + Google News → Sentiment → Authority Filter → Fundamentals → XGBoost/Formula → Response
"""

import asyncio
from fastapi import APIRouter, HTTPException, BackgroundTasks
from pydantic import BaseModel, Field
from typing import List, Dict, Optional

from services.stock_fetcher import fetch_stock_data
from services.news_fetcher import fetch_news_posts
from services.google_news_fetcher import fetch_google_news
from services.authority_filter import filter_authority_posts
from services.sentiment import batch_analyze
from services.fundamentals_scorer import score_fundamentals
from services.prediction_engine import run_prediction
from services.ml_model import is_model_trained, load_models, train_models, _models_trained

router = APIRouter()

# Load models on import
if not _models_trained:
    load_models()


class PredictRequest(BaseModel):
    ticker: str = Field(..., description="Stock ticker symbol (e.g., AAPL)")
    posts: Optional[List[Dict]] = Field(None, description="Pre-fetched posts (optional)")
    price_history: Optional[List[Dict]] = Field(None, description="Pre-fetched price data (optional)")


@router.post("")
async def predict_stock(request: PredictRequest, background_tasks: BackgroundTasks):
    """
    Run the full enhanced prediction pipeline for a ticker.

    Steps:
      1. Fetch stock price + rich fundamentals from yfinance
      2. Fetch news from GDELT + Google News (parallel)
      3. Run sentiment analysis on all posts
      4. Filter authority posts + apply credibility fallback
      5. Score fundamentals (P/E, growth, margins, beta)
      6. Run XGBoost model (or weighted formula fallback)
      7. Return 1h / 4h / 24h predictions with model metadata
    """
    ticker = request.ticker.upper().strip()

    if not ticker or len(ticker) > 10:
        raise HTTPException(status_code=400, detail="Invalid ticker symbol")

    # ── 1. Get price data + fundamentals ──────────────────────────────────────
    if request.price_history:
        price_history = request.price_history
        stock_info = {"name": ticker, "sector": "N/A"}
    else:
        stock_data = fetch_stock_data(ticker, period="5d", interval="1h")
        price_history = stock_data.get("price_history", [])
        stock_info = stock_data.get("info", {"name": ticker})

    if not price_history:
        raise HTTPException(status_code=404, detail=f"No price data for ticker: {ticker}")

    # Score fundamentals from the rich stock info
    fundamentals = score_fundamentals(stock_info)

    # ── 2. Fetch news from multiple sources ────────────────────────────────────
    if request.posts:
        raw_posts = request.posts
    else:
        company_name = stock_info.get("name", ticker)

        # Fetch GDELT and Google News in parallel threads
        loop = asyncio.get_event_loop()
        gdelt_future = loop.run_in_executor(
            None, fetch_news_posts, ticker, company_name, 40
        )
        gnews_future = loop.run_in_executor(
            None, fetch_google_news, ticker, company_name, 30
        )

        gdelt_posts, gnews_posts = await asyncio.gather(gdelt_future, gnews_future)

        # Deduplicate by title similarity (simple exact-title dedup)
        seen_titles = set()
        raw_posts = []
        for p in gdelt_posts + gnews_posts:
            title = p.get("text", "").strip().lower()[:80]
            if title and title not in seen_titles:
                seen_titles.add(title)
                raw_posts.append(p)

        print(f"[Predict] {ticker}: {len(gdelt_posts)} GDELT + {len(gnews_posts)} Google News = {len(raw_posts)} unique posts")

    # ── 3. Sentiment analysis ──────────────────────────────────────────────────
    posts_with_sentiment = batch_analyze(raw_posts) if not any("sentiment" in p for p in raw_posts) else raw_posts

    # ── 4. Authority filtering ─────────────────────────────────────────────────
    authority_posts = filter_authority_posts(posts_with_sentiment, ticker)

    # Credibility fallback: if no authority posts found, use all news with their domain credibility
    if not authority_posts:
        for p in posts_with_sentiment[:20]:
            p["authority"] = {
                "type": p.get("platform", "news"),
                "name": p.get("source", "News"),
                "company": "N/A",
                "tickers": [ticker],
                "credibility_score": p.get("credibility_hint", 0.5),
                "match_method": "credibility_fallback",
            }
        authority_posts = [p for p in posts_with_sentiment[:20] if p.get("credibility_hint", 0) > 0.4]

    # ── 5. Run prediction engine ───────────────────────────────────────────────
    result = run_prediction(
        posts=authority_posts,
        price_history=price_history,
        ticker=ticker,
        fundamentals=fundamentals,
    )

    result["stock_info"] = stock_info
    result["current_price"] = price_history[-1]["close"] if price_history else 0

    # ── 6. Trigger model training in background if not trained ─────────────────
    if not is_model_trained():
        background_tasks.add_task(_train_models_bg)

    return result


@router.get("/model-status")
async def model_status():
    """Check if XGBoost models are trained and ready."""
    trained = is_model_trained()
    return {
        "model_trained": trained,
        "model_type": "xgboost" if trained else "weighted_formula",
        "timeframes": ["1h", "4h", "24h"],
        "status": "ready" if trained else "training_pending",
    }


@router.post("/train")
async def trigger_training(background_tasks: BackgroundTasks):
    """Manually trigger XGBoost model training in background."""
    background_tasks.add_task(_train_models_bg)
    return {"message": "Model training started in background. Check /predict/model-status for progress."}


async def _train_models_bg():
    """Background task to train models without blocking requests."""
    loop = asyncio.get_event_loop()
    await loop.run_in_executor(None, train_models)
