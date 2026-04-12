"""
Authority Filter Service — Layer 3 Credibility Engine
Detects and scores posts from verified authority accounts
(CEOs, government officials, regulatory bodies, official company accounts).

v2: Dynamic trust adjustment via TrustTracker.
Every credibility score is now blended with ±0.10 from historical
Granger-correlation rate and post engagement for each source.
"""

import json
import os
import re
from typing import List, Dict, Optional
from services.trust_tracker import get_trust_adjustment

# Load authority accounts database
_ACCOUNTS_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "authority_accounts.json")
try:
    with open(_ACCOUNTS_PATH, "r") as f:
        _AUTHORITY_DB = json.load(f)
except Exception:
    _AUTHORITY_DB = {"ceos": [], "regulatory": [], "official_accounts": []}

# Build quick lookup structures
_CEO_NAMES = {c["name"].lower(): c for c in _AUTHORITY_DB.get("ceos", [])}
_REGULATORY_NAMES = {r["name"].lower(): r for r in _AUTHORITY_DB.get("regulatory", [])}
_OFFICIAL_NAMES = {o["name"].lower(): o for o in _AUTHORITY_DB.get("official_accounts", [])}

# All known tickers across all authority entities
_TICKER_TO_AUTHORITIES: Dict[str, List[Dict]] = {}
for entry in _AUTHORITY_DB.get("ceos", []) + _AUTHORITY_DB.get("official_accounts", []):
    for ticker in entry.get("tickers", []):
        _TICKER_TO_AUTHORITIES.setdefault(ticker.upper(), []).append(entry)


def filter_authority_posts(posts: List[Dict], ticker: str) -> List[Dict]:
    """
    Filter a list of raw posts to only those from authority sources.
    Enriches each post with authority metadata and credibility score.
    """
    filtered = []
    ticker_up = ticker.upper()

    for post in posts:
        authority_info = _detect_authority(post, ticker_up)
        if authority_info:
            enriched = {**post, "authority": authority_info}
            filtered.append(enriched)

    # Sort by credibility score descending
    filtered.sort(key=lambda p: p["authority"]["credibility_score"], reverse=True)
    return filtered


def score_account_credibility(post: Dict) -> float:
    """
    Compute a credibility score (0.0–1.0) for an account based on
    historical data, engagement, and authority type.
    """
    authority = _detect_authority(post, "")
    return authority["credibility_score"] if authority else 0.0


def _detect_authority(post: Dict, ticker: str) -> Optional[Dict]:
    """
    Detect if a post comes from a known authority source.
    Checks:
      1. Source name / author against authority database
      2. Post text for CEO/official name mentions
      3. Ticker-linked authority lookup
    """
    author = post.get("author", post.get("source", post.get("username", ""))).lower()
    text = post.get("text", post.get("content", post.get("title", ""))).lower()

    # 1. Direct author match
    for name, entry in {**_CEO_NAMES, **_REGULATORY_NAMES, **_OFFICIAL_NAMES}.items():
        if name in author or (entry.get("handle", "") in author):
            return _build_authority_info(entry, "direct_match")

    # 2. Name mention in post text
    for name, entry in {**_CEO_NAMES, **_REGULATORY_NAMES}.items():
        # Check for full name or large part of name in text
        first, *rest = name.split()
        if len(first) > 3 and first in text:
            # Verify ticker match if available
            post_tickers = entry.get("tickers", [])
            if not ticker or not post_tickers or ticker in [t.upper() for t in post_tickers]:
                return _build_authority_info(entry, "name_mention", boost=-0.1)

    # 3. Regulatory keyword match
    regulatory_keywords = {"sec filing", "sec charges", "fed rate", "federal reserve", "cftc", "finra"}
    if any(kw in text for kw in regulatory_keywords):
        return {
            "type": "regulatory",
            "name": "Regulatory Source",
            "credibility_score": 0.75,
            "match_method": "keyword",
            "tickers": [],
        }

    # 4. Ticker-linked authority
    if ticker and ticker in _TICKER_TO_AUTHORITIES:
        for entry in _TICKER_TO_AUTHORITIES[ticker]:
            handle = entry.get("handle", "").lower()
            name_lower = entry.get("name", "").lower()
            if handle in author or name_lower in text:
                return _build_authority_info(entry, "ticker_linked")

    return None  # Not an authority post


def _build_authority_info(entry: Dict, method: str, boost: float = 0.0, post_source: str = "") -> Dict:
    """Build standardized authority info dict with dynamic trust adjustment."""
    base_cred = entry.get("credibility", 0.7)
    # Static boost (e.g. name_mention gets −0.10)
    static_cred = base_cred + boost
    # Dynamic trust adjustment from TrustTracker (±0.10 from historical correlation)
    source_key = post_source or entry.get("name", "")
    trust_adj = get_trust_adjustment(source_key)
    final_cred = round(max(0.0, min(1.0, static_cred + trust_adj)), 4)

    return {
        "type": entry.get("type", "ceo" if "company" in entry else "official"),
        "name": entry.get("name", "Unknown"),
        "company": entry.get("company", entry.get("type", "N/A")),
        "tickers": entry.get("tickers", []),
        "credibility_score": final_cred,
        "trust_adjustment": trust_adj,   # expose for debugging
        "match_method": method,
    }


def get_dynamic_credibility(post: Dict) -> float:
    """
    Compute a dynamic credibility score for ANY post (not just authority posts).
    Used by predict.py to assign baseline credibility to non-authority posts
    with the trust adjustment applied.
    """
    raw_source = (
        post.get("source")
        or post.get("author")
        or post.get("platform")
        or "unknown"
    )
    base = float(post.get("credibility_hint", 0.45))
    adjustment = get_trust_adjustment(raw_source)
    return round(max(0.0, min(1.0, base + adjustment)), 4)
