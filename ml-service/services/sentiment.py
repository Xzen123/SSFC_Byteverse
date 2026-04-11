"""
Sentiment Analysis Service
Uses VADER (primary) and TextBlob (secondary) to score post sentiment.
Returns scores between -1.0 (very negative) and +1.0 (very positive).
"""

from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
from textblob import TextBlob
from typing import Dict, List
import json
import os

# Load high-impact keywords
_ACCOUNTS_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "authority_accounts.json")
try:
    with open(_ACCOUNTS_PATH, "r") as f:
        _KEYWORDS = json.load(f).get("keywords", {})
except Exception:
    _KEYWORDS = {}

_HIGH_IMPACT = set(k.lower() for k in _KEYWORDS.get("high_impact", []))
_BOOSTERS = set(k.lower() for k in _KEYWORDS.get("sentiment_boosters", []))
_DAMPENERS = set(k.lower() for k in _KEYWORDS.get("sentiment_dampeners", []))

_vader = SentimentIntensityAnalyzer()


def analyze_sentiment(text: str) -> Dict:
    """
    Analyze sentiment of a single text string.
    Returns: { vader_score, textblob_score, composite_score, label, has_high_impact }
    """
    if not text or not text.strip():
        return _neutral_result()

    text_lower = text.lower()

    # ── VADER ──────────────────────────────────────────────────────────────────
    vader_scores = _vader.polarity_scores(text)
    vader_compound = vader_scores["compound"]  # -1 to +1

    # ── TextBlob ───────────────────────────────────────────────────────────────
    blob = TextBlob(text)
    tb_polarity = blob.sentiment.polarity  # -1 to +1

    # ── Composite (weighted average) ───────────────────────────────────────────
    composite = round((vader_compound * 0.65) + (tb_polarity * 0.35), 4)

    # ── High-impact keyword boost ──────────────────────────────────────────────
    words = set(text_lower.split())
    has_high_impact = bool(words & _HIGH_IMPACT)

    booster_count = len(words & _BOOSTERS)
    dampener_count = len(words & _DAMPENERS)

    # Mild boost/dampen based on financial keyword hits
    keyword_adj = (booster_count - dampener_count) * 0.05
    composite = round(max(-1.0, min(1.0, composite + keyword_adj)), 4)

    return {
        "vader_score": round(vader_compound, 4),
        "textblob_score": round(tb_polarity, 4),
        "composite_score": composite,
        "label": _score_to_label(composite),
        "has_high_impact": has_high_impact,
        "vader_detail": {
            "pos": vader_scores["pos"],
            "neg": vader_scores["neg"],
            "neu": vader_scores["neu"],
        },
    }


def batch_analyze(posts: List[Dict]) -> List[Dict]:
    """
    Analyze sentiment for a list of post dicts.
    Each post should have a 'text' or 'content' field.
    """
    results = []
    for post in posts:
        text = post.get("text", post.get("content", post.get("title", "")))
        sentiment = analyze_sentiment(text)
        results.append({**post, "sentiment": sentiment})
    return results


def _score_to_label(score: float) -> str:
    if score >= 0.15:
        return "POSITIVE"
    elif score <= -0.15:
        return "NEGATIVE"
    return "NEUTRAL"


def _neutral_result() -> Dict:
    return {
        "vader_score": 0.0,
        "textblob_score": 0.0,
        "composite_score": 0.0,
        "label": "NEUTRAL",
        "has_high_impact": False,
        "vader_detail": {"pos": 0, "neg": 0, "neu": 1},
    }
