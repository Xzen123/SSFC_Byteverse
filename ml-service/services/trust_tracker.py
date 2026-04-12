"""
Trust Tracker — Layer 3 Credibility Engine
============================================
Upgrades L3 from *static* JSON scores to *dynamic* per-source trust tracking.

How it works:
  • Every prediction records which sources contributed sentiment signals.
  • Every source accumulates:
      - total_appearances: how many predictions they contributed to
      - correlated_moves:  how many times Granger causality was significant
                           in a session that included that source
      - avg_engagement:    rolling average of article engagement signals
      - last_seen:         ISO timestamp of most recent appearance
  • Trust adjustment (−0.10 → +0.10) is computed from these stats and
    blended into the static `credibility_score` inside authority_filter.py.

Persistence:
  • Stored as JSON in data/trust_scores.json (survives restarts).
  • Thread-safe writes via a simple file lock.
  • Max 500 source entries (LRU eviction on overflow).

Trust formula:
    correlation_rate = correlated_moves / max(total_appearances, 1)
    engagement_boost = min(0.03, avg_engagement / 100_000 * 0.03)
    adjustment       = (correlation_rate - 0.5) * 0.20 + engagement_boost
    # i.e. sources that correlate 100% of the time get +0.10
    #      sources that never correlate get −0.10
    # clamped to [−0.10, +0.10] before blending
"""

import os
import json
import math
import threading
from datetime import datetime, timezone, timedelta
from typing import Dict, List, Optional

_TRUST_FILE = os.path.join(os.path.dirname(__file__), "..", "data", "trust_scores.json")
_MAX_ENTRIES = 500
_LOCK = threading.Lock()

# In-memory store: { domain/source_key → stats_dict }
_trust_store: Dict[str, Dict] = {}
_loaded = False


# ── Persistence ───────────────────────────────────────────────────────────────

def _load() -> None:
    global _trust_store, _loaded
    if _loaded:
        return
    try:
        with open(_TRUST_FILE, "r") as f:
            _trust_store = json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        _trust_store = {}
    _loaded = True


def _save() -> None:
    try:
        os.makedirs(os.path.dirname(_TRUST_FILE), exist_ok=True)
        # LRU eviction: keep the 500 most-recently-seen sources
        if len(_trust_store) > _MAX_ENTRIES:
            sorted_keys = sorted(
                _trust_store,
                key=lambda k: _trust_store[k].get("last_seen", ""),
                reverse=True
            )
            for old_key in sorted_keys[_MAX_ENTRIES:]:
                del _trust_store[old_key]
        with open(_TRUST_FILE, "w") as f:
            json.dump(_trust_store, f, indent=2)
    except Exception as e:
        print(f"[TrustTracker] Save failed: {e}")


# ── Core API ──────────────────────────────────────────────────────────────────

def _source_key(source: str) -> str:
    """Normalise a source name/domain to a consistent key."""
    return source.lower().strip().replace("www.", "").split("/")[0]


def _default_entry() -> Dict:
    return {
        "total_appearances": 0,
        "correlated_moves":  0,
        "total_engagement":  0.0,
        "last_seen":         datetime.now(timezone.utc).isoformat(),
    }


def record_prediction_session(
    posts: List[Dict],
    causality_significant: bool,
) -> None:
    """
    Call once per prediction to update source stats.

    Args:
        posts:                  List of posts that contributed to the prediction.
        causality_significant:  Whether Granger causality was significant this session.
    """
    with _LOCK:
        _load()
        seen_keys = set()
        now_iso = datetime.now(timezone.utc).isoformat()

        for post in posts:
            raw_source = (
                post.get("source")
                or post.get("author")
                or post.get("platform")
                or "unknown"
            )
            key = _source_key(raw_source)
            if key in seen_keys:
                continue   # count each source once per session
            seen_keys.add(key)

            entry = _trust_store.setdefault(key, _default_entry())
            entry["total_appearances"] += 1
            if causality_significant:
                entry["correlated_moves"] += 1

            # Engagement signal: views + shares×5 + comments×2
            eng = post.get("engagement", {})
            eng_score = (
                eng.get("views", 0)
                + eng.get("shares", 0) * 5
                + eng.get("comments", 0) * 2
            )
            # Rolling average (exponential, alpha=0.1 for stability)
            prev_avg = entry.get("total_engagement", 0.0)
            entry["total_engagement"] = round(prev_avg * 0.9 + eng_score * 0.1, 1)
            entry["last_seen"] = now_iso

        _save()


def get_trust_adjustment(source: str) -> float:
    """
    Return a credibility adjustment for a source in [−0.10, +0.10].

    Sources that historically correlate with price moves get a positive
    boost; sources that never correlate get a negative adjustment.
    New sources (< 3 appearances) get 0.0 (no adjustment yet).
    """
    return get_decayed_trust_adjustment(source)


def get_decayed_trust_adjustment(source: str) -> float:
    """
    Time-decayed trust adjustment.
    effective_trust = raw_trust × exp(-days_since_last_seen / 30)
    Sources not seen in 30 days lose 63% of their trust weight;
    not seen in 60 days lose ~86% etc.
    """
    with _LOCK:
        _load()
        key = _source_key(source)
        entry = _trust_store.get(key)

    if not entry or entry["total_appearances"] < 3:
        return 0.0   # not enough data yet

    total   = entry["total_appearances"]
    corr    = entry["correlated_moves"]
    avg_eng = entry.get("total_engagement", 0.0)

    correlation_rate = corr / total
    corr_adj = (correlation_rate - 0.5) * 0.20
    engagement_bonus = min(0.03, avg_eng / 100_000 * 0.03)
    raw_adjustment = max(-0.10, min(0.10, corr_adj + engagement_bonus))

    # ── Time decay ───────────────────────────────────────────────────────────
    last_seen_str = entry.get("last_seen", "")
    decay_factor  = 1.0
    if last_seen_str:
        try:
            last_seen = datetime.fromisoformat(last_seen_str)
            if last_seen.tzinfo is None:
                last_seen = last_seen.replace(tzinfo=timezone.utc)
            days_ago = (datetime.now(timezone.utc) - last_seen).total_seconds() / 86400
            decay_factor = math.exp(-days_ago / 30.0)   # half-life ≈ 21 days
        except Exception:
            decay_factor = 1.0

    adjustment = round(raw_adjustment * decay_factor, 4)
    return adjustment


def get_source_stats(source: str) -> Optional[Dict]:
    """Return raw stats dict for a source (or None if unseen)."""
    with _LOCK:
        _load()
        return _trust_store.get(_source_key(source))


def get_all_stats() -> Dict[str, Dict]:
    """Return a copy of the full trust store (for the /trust-stats endpoint)."""
    with _LOCK:
        _load()
        return dict(_trust_store)
