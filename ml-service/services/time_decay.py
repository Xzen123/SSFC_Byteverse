"""
Time Decay Service
Computes decay weights for posts based on their age.
Newer posts are weighted more heavily in prediction.
"""

from datetime import datetime, timezone
from typing import Optional
import math


# Decay configuration per timeframe
DECAY_CONFIG = {
    "1h":  {"half_life_hours": 1.0,  "max_age_hours": 4},
    "4h":  {"half_life_hours": 3.0,  "max_age_hours": 12},
    "24h": {"half_life_hours": 12.0, "max_age_hours": 48},
}


def compute_time_decay(post_timestamp: str, timeframe: str = "1h") -> float:
    """
    Compute time decay weight for a post given its age and target timeframe.
    Uses exponential decay: weight = e^(-λ * age_hours)
    λ = ln(2) / half_life_hours

    Returns weight in range [0.0, 1.0]
    """
    try:
        config = DECAY_CONFIG.get(timeframe, DECAY_CONFIG["1h"])
        half_life = config["half_life_hours"]
        max_age = config["max_age_hours"]

        # Parse timestamp
        post_dt = _parse_timestamp(post_timestamp)
        now = datetime.now(timezone.utc)

        age_hours = (now - post_dt).total_seconds() / 3600.0
        age_hours = max(0.0, age_hours)

        # Beyond max age → negligible weight
        if age_hours > max_age:
            return 0.05

        # Exponential decay
        lam = math.log(2) / half_life
        weight = math.exp(-lam * age_hours)
        return round(max(0.05, min(1.0, weight)), 4)

    except Exception:
        return 0.5  # Default neutral weight on error


def get_age_bucket(post_timestamp: str) -> str:
    """Return human-readable age bucket for a post."""
    try:
        post_dt = _parse_timestamp(post_timestamp)
        now = datetime.now(timezone.utc)
        age_hours = (now - post_dt).total_seconds() / 3600.0

        if age_hours < 1:
            return "< 1 hour"
        elif age_hours < 4:
            return "1–4 hours"
        elif age_hours < 24:
            return "4–24 hours"
        else:
            return "> 24 hours"
    except Exception:
        return "unknown"


def _parse_timestamp(ts: str) -> datetime:
    """Parse ISO timestamp, ensuring timezone awareness."""
    if ts.endswith("Z"):
        ts = ts[:-1] + "+00:00"
    dt = datetime.fromisoformat(ts)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt
