"""
Core Prediction Engine
Combines sentiment scores, credibility weights, time decay, and technical
indicators into final 1h / 4h / 24h stock movement predictions.
"""

import math
import numpy as np
from typing import List, Dict, Tuple
from datetime import datetime, timezone

from services.time_decay import compute_time_decay
from services.technical_indicators import compute_indicators


# Thresholds for direction classification
DIRECTION_UP_THRESHOLD = 0.12
DIRECTION_DOWN_THRESHOLD = -0.12

# Anomaly: post engagement significantly above average
ANOMALY_ENGAGEMENT_MULTIPLIER = 3.0

# Weights for combining signals
WEIGHTS = {
    "1h":  {"sentiment": 0.55, "technical": 0.35, "volume": 0.10},
    "4h":  {"sentiment": 0.40, "technical": 0.45, "volume": 0.15},
    "24h": {"sentiment": 0.25, "technical": 0.60, "volume": 0.15},
}


def run_prediction(
    posts: List[Dict],
    price_history: List[Dict],
    ticker: str,
) -> Dict:
    """
    Main prediction function.
    Returns predictions for 1h, 4h, 24h timeframes.
    """
    # ── Technical indicators ──────────────────────────────────────────────────
    tech = compute_indicators(price_history)
    tech_momentum = tech.get("momentum_score", 0.0)

    # ── Posts with sentiment already attached ─────────────────────────────────
    # Each post should have: sentiment.composite_score, authority.credibility_score, published_at
    scored_posts = [p for p in posts if p.get("sentiment") and p.get("authority")]

    # ── Compute weighted sentiment per timeframe ───────────────────────────────
    predictions = {}
    reasoning_global = _build_reasoning(tech, scored_posts)
    anomalies = _detect_anomalies(scored_posts)
    conflicts = []

    for tf in ["1h", "4h", "24h"]:
        w = WEIGHTS[tf]
        sentiment_score = _weighted_sentiment(scored_posts, tf)
        vol_score = _volume_signal(tech)

        # Final composite score
        raw_score = (
            w["sentiment"] * sentiment_score
            + w["technical"] * tech_momentum
            + w["volume"] * vol_score
        )

        direction = _classify_direction(raw_score)
        confidence = _compute_confidence(raw_score, scored_posts, tf)

        # Conflict detection: sentiment says UP but technicals say DOWN
        conflict = _detect_conflict(sentiment_score, tech_momentum)
        if conflict:
            conflicts.append({"timeframe": tf, "detail": conflict})
            confidence = max(30, confidence - 15)  # penalize confidence on conflict

        predictions[tf] = {
            "direction": direction,
            "confidence": confidence,
            "score": round(raw_score, 4),
            "sentiment_contribution": round(w["sentiment"] * sentiment_score, 4),
            "technical_contribution": round(w["technical"] * tech_momentum, 4),
            "volume_contribution": round(w["volume"] * vol_score, 4),
        }

    risk_level = _compute_risk(predictions, conflicts, anomalies)

    return {
        "ticker": ticker.upper(),
        "predictions": predictions,
        "technical_indicators": tech,
        "risk_level": risk_level,
        "anomalies": anomalies,
        "conflicts": conflicts,
        "reasoning": reasoning_global,
        "posts_analyzed": len(scored_posts),
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


# ── Helpers ────────────────────────────────────────────────────────────────────

def _weighted_sentiment(posts: List[Dict], timeframe: str) -> float:
    """Compute credibility × time_decay weighted average sentiment."""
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

    if total_weight == 0:
        return 0.0

    return round(weighted_sum / total_weight, 4)


def _classify_direction(score: float) -> str:
    if score >= DIRECTION_UP_THRESHOLD:
        return "UP"
    elif score <= DIRECTION_DOWN_THRESHOLD:
        return "DOWN"
    return "STABLE"


def _compute_confidence(score: float, posts: List[Dict], timeframe: str) -> int:
    """
    Compute confidence percentage.
    Base: signal strength + post count + agreement factor.
    """
    base = min(85, abs(score) * 200 + 35)

    # More posts → more confidence (up to +10)
    post_bonus = min(10, len(posts) * 1.5)

    # Check agreement between individual post sentiments
    agreement_bonus = 0.0
    if posts:
        sentiments = [p["sentiment"]["composite_score"] for p in posts]
        signs = [1 if s > 0 else (-1 if s < 0 else 0) for s in sentiments]
        dominant_sign = max(set(signs), key=signs.count)
        agreement_ratio = signs.count(dominant_sign) / len(signs)
        agreement_bonus = (agreement_ratio - 0.5) * 20  # up to +10

    # Longer timeframe → slightly lower confidence (more uncertainty)
    tf_penalty = {"1h": 0, "4h": -3, "24h": -7}[timeframe]

    final = base + post_bonus + agreement_bonus + tf_penalty
    return int(max(20, min(95, final)))


def _volume_signal(tech: Dict) -> float:
    """Map volume trend and MA signal into a -1 to 1 score."""
    vol = tech.get("volume_trend", "NORMAL")
    ma = tech.get("ma_signal", "NEUTRAL")

    base = {"BULLISH": 0.5, "BEARISH": -0.5, "NEUTRAL": 0.0}[ma]
    vol_mult = {"HIGH": 1.3, "NORMAL": 1.0, "LOW": 0.8}[vol]

    return round(base * vol_mult, 4)


def _detect_anomalies(posts: List[Dict]) -> List[Dict]:
    """Detect posts with anomalously high engagement."""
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
    """Detect when sentiment and technical indicators contradict each other."""
    sent_up = sentiment_score > 0.15
    sent_down = sentiment_score < -0.15
    tech_up = tech_momentum > 0.3
    tech_down = tech_momentum < -0.3

    if sent_up and tech_down:
        return "Positive sentiment conflicts with bearish technical momentum"
    if sent_down and tech_up:
        return "Negative sentiment conflicts with bullish technical momentum"
    return ""


def _build_reasoning(tech: Dict, posts: List[Dict]) -> List[str]:
    """Build human-readable reasoning bullets."""
    reasons = []

    rsi = tech.get("rsi", 50)
    ma_signal = tech.get("ma_signal", "NEUTRAL")
    vol_trend = tech.get("volume_trend", "NORMAL")

    if rsi >= 70:
        reasons.append(f"RSI at {rsi:.1f} indicates overbought conditions — potential reversal risk")
    elif rsi <= 30:
        reasons.append(f"RSI at {rsi:.1f} indicates oversold conditions — potential bounce opportunity")
    else:
        reasons.append(f"RSI at {rsi:.1f} — neutral momentum zone")

    if ma_signal == "BULLISH":
        reasons.append("Price is above MA10 and MA50 — bullish trend alignment")
    elif ma_signal == "BEARISH":
        reasons.append("Price is below MA10 and MA50 — bearish trend alignment")
    else:
        reasons.append("Moving averages show mixed signals — no clear trend direction")

    if vol_trend == "HIGH":
        reasons.append("Volume is significantly above average — strong market conviction")
    elif vol_trend == "LOW":
        reasons.append("Low volume — weak conviction, move may not sustain")

    if posts:
        positive = sum(1 for p in posts if p.get("sentiment", {}).get("label") == "POSITIVE")
        negative = sum(1 for p in posts if p.get("sentiment", {}).get("label") == "NEGATIVE")
        reasons.append(
            f"Analyzed {len(posts)} authority posts: {positive} positive, {negative} negative signals"
        )

        top_cred = max(posts, key=lambda p: p.get("authority", {}).get("credibility_score", 0), default=None)
        if top_cred:
            name = top_cred.get("authority", {}).get("name", "Authority source")
            label = top_cred.get("sentiment", {}).get("label", "NEUTRAL")
            reasons.append(f"Highest-credibility source ({name}) expressed {label} sentiment")

    return reasons


def _compute_risk(predictions: Dict, conflicts: List, anomalies: List) -> str:
    """Compute overall risk level based on prediction conflicts and confidence."""
    avg_confidence = sum(predictions[tf]["confidence"] for tf in predictions) / 3
    divergent = len(set(predictions[tf]["direction"] for tf in predictions)) > 1

    if conflicts or (divergent and anomalies):
        return "HIGH"
    elif divergent or avg_confidence < 55:
        return "MEDIUM"
    return "LOW"
