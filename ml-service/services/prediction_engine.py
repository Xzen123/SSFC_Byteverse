"""
Core Prediction Engine — Enhanced
Combines XGBoost ML inference (primary) with weighted formula fallback.
Integrates sentiment, fundamentals, technical indicators, and news signals.
"""

import math
import numpy as np
from typing import List, Dict, Tuple
from datetime import datetime, timezone

from services.time_decay import compute_time_decay
from services.technical_indicators import compute_indicators
from services.ml_model import (
    is_model_trained, predict_with_model, build_feature_vector, _models_trained
)


# ── Fallback formula weights (used when XGBoost not trained) ──────────────────
WEIGHTS = {
    "1h":  {"sentiment": 0.45, "technical": 0.35, "volume": 0.10, "fundamentals": 0.10},
    "4h":  {"sentiment": 0.30, "technical": 0.40, "volume": 0.15, "fundamentals": 0.15},
    "24h": {"sentiment": 0.15, "technical": 0.50, "volume": 0.15, "fundamentals": 0.20},
}

DIRECTION_UP_THRESHOLD = 0.12
DIRECTION_DOWN_THRESHOLD = -0.12
ANOMALY_ENGAGEMENT_MULTIPLIER = 3.0


def run_prediction(
    posts: List[Dict],
    price_history: List[Dict],
    ticker: str,
    fundamentals: Dict = None,
) -> Dict:
    """
    Main prediction function.
    Returns predictions for 1h, 4h, 24h timeframes.
    Tries XGBoost first; falls back to weighted formula.
    """
    fundamentals = fundamentals or {}

    # ── Technical indicators ───────────────────────────────────────────────────
    tech = compute_indicators(price_history)
    tech_momentum = tech.get("momentum_score", 0.0)

    # ── Posts with sentiment ───────────────────────────────────────────────────
    scored_posts = [p for p in posts if p.get("sentiment") and p.get("authority")]

    # ── Aggregate sentiment signals ────────────────────────────────────────────
    sentiment_score = _weighted_sentiment(scored_posts, "1h")  # overall sentiment
    news_sentiment = _extract_news_sentiment(scored_posts)
    agreement_ratio = _compute_agreement_ratio(scored_posts)
    post_count = len(scored_posts)

    # ── Fundamentals ──────────────────────────────────────────────────────────
    fundamentals_score = fundamentals.get("score", 0.0)
    beta = fundamentals.get("beta", 1.0)

    # ── Try XGBoost inference ──────────────────────────────────────────────────
    model_used = "formula"
    xgb_results = {}

    if _models_trained:
        fv = build_feature_vector(
            tech=tech,
            sentiment_score=sentiment_score,
            post_count=post_count,
            agreement_ratio=agreement_ratio,
            fundamentals_score=fundamentals_score,
            beta=beta,
            news_sentiment=news_sentiment,
        )
        xgb_results = predict_with_model(fv)
        if xgb_results:
            model_used = "xgboost"

    # ── Build predictions ─────────────────────────────────────────────────────
    reasoning_global = _build_reasoning(tech, scored_posts, fundamentals)
    anomalies = _detect_anomalies(scored_posts)
    conflicts = []
    predictions = {}

    for tf in ["1h", "4h", "24h"]:
        if model_used == "xgboost" and tf in xgb_results:
            # Use XGBoost result — enrich with contribution breakdown
            xgb = xgb_results[tf]
            w = WEIGHTS[tf]
            sent_tf = _weighted_sentiment(scored_posts, tf)
            vol_score = _volume_signal(tech)

            predictions[tf] = {
                "direction": xgb["direction"],
                "confidence": xgb["confidence"],
                "score": xgb["score"],
                "sentiment_contribution": round(w["sentiment"] * sent_tf, 4),
                "technical_contribution": round(w["technical"] * tech_momentum, 4),
                "volume_contribution": round(w["volume"] * vol_score, 4),
                "fundamentals_contribution": round(w["fundamentals"] * fundamentals_score, 4),
                "prob_up": xgb.get("prob_up", 0),
                "prob_stable": xgb.get("prob_stable", 0),
                "prob_down": xgb.get("prob_down", 0),
            }
        else:
            # Fallback: weighted formula
            w = WEIGHTS[tf]
            sent_tf = _weighted_sentiment(scored_posts, tf)
            vol_score = _volume_signal(tech)

            raw_score = (
                w["sentiment"] * sent_tf
                + w["technical"] * tech_momentum
                + w["volume"] * vol_score
                + w["fundamentals"] * fundamentals_score
            )

            direction = _classify_direction(raw_score)
            confidence = _compute_confidence(raw_score, scored_posts, tf)

            predictions[tf] = {
                "direction": direction,
                "confidence": confidence,
                "score": round(raw_score, 4),
                "sentiment_contribution": round(w["sentiment"] * sent_tf, 4),
                "technical_contribution": round(w["technical"] * tech_momentum, 4),
                "volume_contribution": round(w["volume"] * vol_score, 4),
                "fundamentals_contribution": round(w["fundamentals"] * fundamentals_score, 4),
            }

        # Conflict detection (applies regardless of model)
        sent_tf = predictions[tf].get("sentiment_contribution", 0) / max(WEIGHTS[tf]["sentiment"], 0.01)
        conflict = _detect_conflict(sent_tf, tech_momentum)
        if conflict:
            conflicts.append({"timeframe": tf, "detail": conflict})
            predictions[tf]["confidence"] = max(30, predictions[tf]["confidence"] - 15)

    risk_level = _compute_risk(predictions, conflicts, anomalies)

    return {
        "ticker": ticker.upper(),
        "predictions": predictions,
        "technical_indicators": tech,
        "fundamentals": fundamentals,
        "risk_level": risk_level,
        "anomalies": anomalies,
        "conflicts": conflicts,
        "reasoning": reasoning_global,
        "posts_analyzed": post_count,
        "model_used": model_used,
        "data_sources": _get_data_sources(scored_posts),
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


# ── Helpers ─────────────────────────────────────────────────────────────────────

def _weighted_sentiment(posts: List[Dict], timeframe: str) -> float:
    if not posts:
        return 0.0

    total_weight = 0.0
    weighted_sum = 0.0

    for post in posts:
        ts = post.get("published_at", datetime.now(timezone.utc).isoformat())
        decay = compute_time_decay(ts, timeframe)
        cred = post["authority"]["credibility_score"]
        sent = post["sentiment"]["composite_score"]
        w = decay * cred
        weighted_sum += sent * w
        total_weight += w

    return round(weighted_sum / total_weight, 4) if total_weight > 0 else 0.0


def _extract_news_sentiment(posts: List[Dict]) -> float:
    """Average sentiment from news platform posts only."""
    news = [p for p in posts if p.get("platform") in ("news", "google_news")]
    if not news:
        return 0.0
    scores = [p["sentiment"]["composite_score"] for p in news]
    return round(sum(scores) / len(scores), 4)


def _compute_agreement_ratio(posts: List[Dict]) -> float:
    """Fraction of posts agreeing with the dominant sentiment direction."""
    if not posts:
        return 0.5
    scores = [p["sentiment"]["composite_score"] for p in posts]
    signs = [1 if s > 0 else (-1 if s < 0 else 0) for s in scores]
    if not signs:
        return 0.5
    dominant = max(set(signs), key=signs.count)
    return round(signs.count(dominant) / len(signs), 4)


def _classify_direction(score: float) -> str:
    if score >= DIRECTION_UP_THRESHOLD:
        return "UP"
    elif score <= DIRECTION_DOWN_THRESHOLD:
        return "DOWN"
    return "STABLE"


def _compute_confidence(score: float, posts: List[Dict], timeframe: str) -> int:
    base = min(85, abs(score) * 200 + 35)
    post_bonus = min(10, len(posts) * 1.5)
    agreement_bonus = (_compute_agreement_ratio(posts) - 0.5) * 20
    tf_penalty = {"1h": 0, "4h": -3, "24h": -7}[timeframe]
    final = base + post_bonus + agreement_bonus + tf_penalty
    return int(max(20, min(95, final)))


def _volume_signal(tech: Dict) -> float:
    vol = tech.get("volume_trend", "NORMAL")
    macd_cross = tech.get("macd", {}).get("crossover", "NEUTRAL")
    obv = tech.get("obv_trend", "NEUTRAL")
    ma = tech.get("ma_signal", "NEUTRAL")

    # Combine multiple signals
    signal = 0.0
    signal += {"BULLISH": 0.3, "NEUTRAL": 0.0, "BEARISH": -0.3}.get(ma, 0)
    signal += {"BULLISH": 0.2, "NEUTRAL": 0.0, "BEARISH": -0.2}.get(macd_cross, 0)
    signal += {"RISING": 0.1, "NEUTRAL": 0.0, "FALLING": -0.1}.get(obv, 0)
    vol_mult = {"HIGH": 1.2, "NORMAL": 1.0, "LOW": 0.8}.get(vol, 1.0)

    return round(float(np.clip(signal * vol_mult, -1.0, 1.0)), 4)


def _detect_anomalies(posts: List[Dict]) -> List[Dict]:
    if not posts:
        return []
    engagements = []
    for p in posts:
        eng = p.get("engagement", {})
        total = eng.get("views", 0) + eng.get("shares", 0) * 5 + eng.get("comments", 0) * 2
        engagements.append(total)
    if not engagements:
        return []
    avg_eng = sum(engagements) / len(engagements)
    anomalies = []
    for i, (post, eng) in enumerate(zip(posts, engagements)):
        if avg_eng > 0 and eng > avg_eng * ANOMALY_ENGAGEMENT_MULTIPLIER:
            anomalies.append({
                "post_id": post.get("id", f"post_{i}"),
                "author": post.get("author", "Unknown"),
                "text": post.get("text", "")[:100],
                "engagement_ratio": round(eng / avg_eng, 1),
                "sentiment": post.get("sentiment", {}).get("label", "NEUTRAL"),
            })
    return anomalies


def _detect_conflict(sentiment_score: float, tech_momentum: float) -> str:
    if sentiment_score > 0.15 and tech_momentum < -0.3:
        return "Positive sentiment conflicts with bearish technical momentum"
    if sentiment_score < -0.15 and tech_momentum > 0.3:
        return "Negative sentiment conflicts with bullish technical momentum"
    return ""


def _get_data_sources(posts: List[Dict]) -> List[str]:
    """Return list of unique platforms that contributed posts."""
    platforms = set(p.get("platform", "unknown") for p in posts)
    sources = []
    if "news" in platforms:
        sources.append("gdelt")
    if "google_news" in platforms:
        sources.append("google_news")
    if not sources:
        sources.append("news")
    return sources


def _build_reasoning(tech: Dict, posts: List[Dict], fundamentals: Dict) -> List[str]:
    reasons = []

    rsi = tech.get("rsi", 50)
    ma_signal = tech.get("ma_signal", "NEUTRAL")
    vol_trend = tech.get("volume_trend", "NORMAL")
    macd = tech.get("macd", {})
    bb = tech.get("bollinger_bands", {})
    obv = tech.get("obv_trend", "NEUTRAL")

    # RSI
    if rsi >= 70:
        reasons.append(f"RSI {rsi:.1f} — overbought zone, potential reversal risk")
    elif rsi <= 30:
        reasons.append(f"RSI {rsi:.1f} — oversold zone, potential bounce opportunity")
    else:
        reasons.append(f"RSI {rsi:.1f} — neutral momentum zone")

    # MA
    if ma_signal == "BULLISH":
        reasons.append("Price above MA10 & MA50 — bullish trend alignment")
    elif ma_signal == "BEARISH":
        reasons.append("Price below MA10 & MA50 — bearish trend alignment")

    # MACD
    if macd.get("crossover") == "BULLISH":
        reasons.append(f"MACD histogram positive ({macd.get('histogram', 0):.4f}) — bullish momentum")
    elif macd.get("crossover") == "BEARISH":
        reasons.append(f"MACD histogram negative ({macd.get('histogram', 0):.4f}) — bearish momentum")

    # Bollinger Bands
    bb_sig = bb.get("signal", "NEUTRAL")
    if bb_sig == "OVERSOLD":
        reasons.append(f"Price near lower Bollinger Band (%B={bb.get('pct_b', 0.5):.2f}) — oversold territory")
    elif bb_sig == "OVERBOUGHT":
        reasons.append(f"Price near upper Bollinger Band (%B={bb.get('pct_b', 0.5):.2f}) — overbought territory")

    # OBV
    if obv == "RISING":
        reasons.append("OBV rising — volume confirming upward price trend")
    elif obv == "FALLING":
        reasons.append("OBV falling — volume confirming downward price pressure")

    # Volume
    if vol_trend == "HIGH":
        reasons.append("Volume significantly above average — strong market conviction")
    elif vol_trend == "LOW":
        reasons.append("Low volume — weak conviction, move may not sustain")

    # Fundamental signals
    for sig in fundamentals.get("signals", [])[:3]:
        reasons.append(f"[Fundamentals] {sig}")

    # Posts
    if posts:
        pos = sum(1 for p in posts if p.get("sentiment", {}).get("label") == "POSITIVE")
        neg = sum(1 for p in posts if p.get("sentiment", {}).get("label") == "NEGATIVE")
        reasons.append(f"Analyzed {len(posts)} authority posts: {pos} positive, {neg} negative")

        top = max(posts, key=lambda p: p.get("authority", {}).get("credibility_score", 0), default=None)
        if top:
            name = top.get("authority", {}).get("name", "Authority source")
            label = top.get("sentiment", {}).get("label", "NEUTRAL")
            reasons.append(f"Highest-credibility source ({name}) expressed {label} sentiment")

    return reasons


def _compute_risk(predictions: Dict, conflicts: List, anomalies: List) -> str:
    avg_confidence = sum(predictions[tf]["confidence"] for tf in predictions) / 3
    divergent = len(set(predictions[tf]["direction"] for tf in predictions)) > 1
    if conflicts or (divergent and anomalies):
        return "HIGH"
    elif divergent or avg_confidence < 55:
        return "MEDIUM"
    return "LOW"
