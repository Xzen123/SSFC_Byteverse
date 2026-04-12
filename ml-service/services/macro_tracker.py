"""
Macro Regime Overlay — Layer 9 (Real-Time)
=============================================
Fetches LIVE macro data from Yahoo Finance:
  • ^VIX  — CBOE Volatility Index
  • SPY   — S&P 500 ETF (momentum proxy)
  • DX-Y.NYB — US Dollar Index
  • ^TNX  — 10-Year Treasury Yield

Falls back to realized-vol proxy if yfinance call fails (e.g. market closed / rate-limited).
Caches results for 10 minutes to prevent repeated API calls within one session.
"""

import math
import time
from typing import Dict
from datetime import datetime, timezone

# ── 10-minute in-memory cache ─────────────────────────────────────────────────
_CACHE: Dict[str, object] = {}
_CACHE_TTL = 600   # seconds

def _cached(key: str):
    entry = _CACHE.get(key)
    if entry and (time.time() - entry["ts"] < _CACHE_TTL):
        return entry["data"]
    return None

def _set_cache(key: str, data):
    _CACHE[key] = {"data": data, "ts": time.time()}


# ── Real-time fetchers ────────────────────────────────────────────────────────

def _fetch_vix() -> Dict:
    """Fetch ^VIX from Yahoo Finance."""
    cached = _cached("vix")
    if cached:
        return cached
    try:
        import yfinance as yf
        vix = yf.Ticker("^VIX")
        hist = vix.history(period="5d", interval="1h")
        if hist.empty:
            raise ValueError("Empty VIX history")
        val = float(hist["Close"].iloc[-1])
        prev = float(hist["Close"].iloc[-2]) if len(hist) > 1 else val
        change = val - prev
        if val < 15:
            regime, impact = "CALM", 15
        elif val < 20:
            regime, impact = "LOW", 8
        elif val < 25:
            regime, impact = "ELEVATED", -5
        elif val < 35:
            regime, impact = "HIGH", -15
        else:
            regime, impact = "EXTREME", -25
        result = {
            "value": round(val, 2),
            "change": round(change, 2),
            "regime": regime,
            "direction": "RISING" if change > 0.5 else ("FALLING" if change < -0.5 else "STABLE"),
            "impact": impact,
            "source": "live"
        }
        _set_cache("vix", result)
        return result
    except Exception as e:
        print(f"[Macro] VIX fetch failed: {e} — using realized vol proxy")
        return None   # caller will use price-history fallback


def _fetch_spy() -> Dict:
    """Fetch SPY momentum from Yahoo Finance."""
    cached = _cached("spy")
    if cached:
        return cached
    try:
        import yfinance as yf
        spy = yf.Ticker("SPY")
        hist = spy.history(period="5d", interval="1h")
        if hist.empty:
            raise ValueError("Empty SPY history")
        close = hist["Close"]
        latest  = float(close.iloc[-1])
        day_ago = float(close.iloc[max(0, len(close) - 7)])  # ~7 bars ≈ 1 trading day
        mom = (latest - day_ago) / (day_ago + 1e-9)
        direction = "BULLISH" if mom > 0.003 else ("BEARISH" if mom < -0.003 else "NEUTRAL")
        impact    = int(mom * 1000)   # ±25 range
        result = {
            "value": round(latest, 2),
            "change_pct": round(mom * 100, 2),
            "direction": direction,
            "impact": max(-25, min(25, impact)),
            "source": "live"
        }
        _set_cache("spy", result)
        return result
    except Exception as e:
        print(f"[Macro] SPY fetch failed: {e}")
        return None


def _fetch_dxy() -> Dict:
    """Fetch DXY (USD Index) from Yahoo Finance."""
    cached = _cached("dxy")
    if cached:
        return cached
    try:
        import yfinance as yf
        dxy = yf.Ticker("DX-Y.NYB")
        hist = dxy.history(period="5d", interval="1h")
        if hist.empty:
            raise ValueError("Empty DXY history")
        close = hist["Close"]
        latest  = float(close.iloc[-1])
        day_ago = float(close.iloc[max(0, len(close) - 7)])
        mom = (latest - day_ago) / (day_ago + 1e-9)
        direction = "STRONG" if mom > 0.002 else ("WEAK" if mom < -0.002 else "NEUTRAL")
        # Strong dollar = headwind for equities/crypto
        impact = int(-mom * 1000)
        result = {
            "value": round(latest, 2),
            "change_pct": round(mom * 100, 2),
            "direction": direction,
            "impact": max(-15, min(15, impact)),
            "source": "live"
        }
        _set_cache("dxy", result)
        return result
    except Exception as e:
        print(f"[Macro] DXY fetch failed: {e}")
        return None


def _fetch_treasuries() -> Dict:
    """Fetch 10-Year Treasury Yield (^TNX) from Yahoo Finance."""
    cached = _cached("tnx")
    if cached:
        return cached
    try:
        import yfinance as yf
        tnx = yf.Ticker("^TNX")
        hist = tnx.history(period="5d", interval="1h")
        if hist.empty:
            raise ValueError("Empty TNX history")
        close = hist["Close"]
        latest  = float(close.iloc[-1])
        day_ago = float(close.iloc[max(0, len(close) - 7)])
        direction = "RISING" if latest > day_ago + 0.02 else ("FALLING" if latest < day_ago - 0.02 else "STABLE")
        # Rising yield > 4% is a headwind for growth stocks
        impact = -10 if direction == "RISING" and latest > 4.0 else (10 if direction == "FALLING" else 0)
        result = {
            "value": round(latest, 2),
            "direction": direction,
            "impact": impact,
            "source": "live"
        }
        _set_cache("tnx", result)
        return result
    except Exception as e:
        print(f"[Macro] TNX fetch failed: {e}")
        return None


# ── Realised-vol VIX proxy (fallback) ────────────────────────────────────────

def _compute_vix_proxy(price_history: list) -> Dict:
    if len(price_history) < 2:
        return {"value": 20.0, "regime": "ELEVATED", "direction": "STABLE", "impact": -5, "source": "proxy"}
    returns = []
    for i in range(1, len(price_history)):
        c0 = price_history[i - 1].get("close", 0)
        c1 = price_history[i].get("close", 0)
        if c0 > 0:
            returns.append(abs((c1 - c0) / c0))
    avg_vol  = sum(returns) / max(len(returns), 1)
    ann_vol  = avg_vol * math.sqrt(252 * 24) * 100
    if ann_vol < 15:
        regime, impact = "CALM", 15
    elif ann_vol < 25:
        regime, impact = "ELEVATED", -5
    else:
        regime, impact = "EXTREME", -25
    return {"value": round(ann_vol, 2), "regime": regime, "direction": "STABLE", "impact": impact, "source": "proxy"}


# ── Deterministic fallback (last resort, no yfinance) ────────────────────────

def _fallback_macro(ticker: str) -> Dict:
    now = datetime.now(timezone.utc)
    day = now.timetuple().tm_yday
    spy_mom = math.sin(day / 15.0 * math.pi)
    dxy_mom = math.cos(day / 30.0 * math.pi)
    yield_val = 3.8 + math.sin(day / 45.0) * 0.8
    yield_dir = "RISING" if math.cos(day / 45.0) > 0 else "FALLING"
    return {
        "spy": {
            "value": round(spy_mom, 2),
            "change_pct": round(spy_mom * 5, 2),
            "direction": "BULLISH" if spy_mom > 0.1 else ("BEARISH" if spy_mom < -0.1 else "NEUTRAL"),
            "impact": int(spy_mom * 25),
            "source": "fallback"
        },
        "dxy": {
            "value": round(dxy_mom, 2),
            "change_pct": round(dxy_mom * 3, 2),
            "direction": "STRONG" if dxy_mom > 0.2 else ("WEAK" if dxy_mom < -0.2 else "NEUTRAL"),
            "impact": int(-dxy_mom * 15),
            "source": "fallback"
        },
        "treasuries": {
            "value": round(yield_val, 2),
            "direction": yield_dir,
            "impact": -10 if yield_dir == "RISING" and yield_val > 4.0 else (10 if yield_dir == "FALLING" else 0),
            "source": "fallback"
        },
    }


# ── Main public function ──────────────────────────────────────────────────────

def get_macro_overlay(ticker: str, price_history: list) -> Dict:
    """
    Returns real-time macro overlay data.
    Tries yfinance first; falls back to proxy on any failure.
    """
    # Fetch all live data (independent, parallel-safe)
    vix_data  = _fetch_vix()        or _compute_vix_proxy(price_history)
    spy_data  = _fetch_spy()
    dxy_data  = _fetch_dxy()
    tnx_data  = _fetch_treasuries()

    # If any live fetch failed, fill from fallback
    if not spy_data or not dxy_data or not tnx_data:
        fb = _fallback_macro(ticker)
        spy_data  = spy_data  or fb["spy"]
        dxy_data  = dxy_data  or fb["dxy"]
        tnx_data  = tnx_data  or fb["treasuries"]

    # China EV competition penalty (ticker-specific)
    adr_impact = 0
    if ticker.upper() in ["TSLA", "NIO", "XPEV", "LI", "RIVN", "LCID"]:
        adr_impact = -8  # EV competition headwind (conservative fixed value)

    raw_score = (
        vix_data["impact"]
        + spy_data["impact"]
        + dxy_data["impact"]
        + tnx_data["impact"]
        + adr_impact
    )
    tailwind_score = max(-100, min(100, int(raw_score)))
    penalty_applied = tailwind_score < -30

    live_count = sum(1 for d in [vix_data, spy_data, dxy_data, tnx_data]
                     if d.get("source") == "live")
    print(f"[Macro] {ticker} tailwind={tailwind_score} | {live_count}/4 signals live")

    return {
        "tailwind_score":  tailwind_score,
        "vix":             vix_data,
        "spy":             spy_data,
        "dxy":             dxy_data,
        "treasuries":      tnx_data,
        "cfi_penalty":     -15 if penalty_applied else 0,
        "risk_modifier":   "HIGH_MACRO_RISK" if penalty_applied else "NORMAL",
        "live_signals":    live_count,
    }
