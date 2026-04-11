"""
Technical Indicators Service
Computes RSI, Moving Averages, Volume Trend from OHLCV data
"""

import pandas as pd
import numpy as np
from typing import List, Dict


def compute_indicators(price_history: List[Dict]) -> Dict:
    """
    Compute RSI, MA10, MA50, Volume Trend from price history.
    Returns a dict of indicator values and signals.
    """
    if len(price_history) < 10:
        return _empty_indicators()

    df = pd.DataFrame(price_history)
    df["close"] = pd.to_numeric(df["close"], errors="coerce")
    df["volume"] = pd.to_numeric(df["volume"], errors="coerce")
    df = df.dropna(subset=["close"])

    closes = df["close"]
    volumes = df["volume"]

    # ── RSI (14-period) ──────────────────────────────────────────────────────
    rsi = _compute_rsi(closes, period=14)
    rsi_signal = _rsi_signal(rsi)

    # ── Moving Averages ───────────────────────────────────────────────────────
    ma10 = closes.rolling(window=min(10, len(closes))).mean().iloc[-1]
    ma50 = closes.rolling(window=min(50, len(closes))).mean().iloc[-1]
    current_price = closes.iloc[-1]

    ma_signal = "BULLISH" if current_price > ma10 > ma50 else (
        "BEARISH" if current_price < ma10 < ma50 else "NEUTRAL"
    )

    # ── Volume Trend ──────────────────────────────────────────────────────────
    recent_vol = volumes.iloc[-5:].mean() if len(volumes) >= 5 else volumes.mean()
    avg_vol = volumes.mean()
    vol_ratio = round(float(recent_vol / avg_vol), 2) if avg_vol > 0 else 1.0
    vol_trend = "HIGH" if vol_ratio > 1.3 else ("LOW" if vol_ratio < 0.7 else "NORMAL")

    # ── Momentum Score (-1 to +1) ─────────────────────────────────────────────
    momentum = 0.0
    if rsi_signal == "OVERBOUGHT":
        momentum -= 0.3
    elif rsi_signal == "OVERSOLD":
        momentum += 0.3

    if ma_signal == "BULLISH":
        momentum += 0.4
    elif ma_signal == "BEARISH":
        momentum -= 0.4

    if vol_trend == "HIGH":
        momentum += 0.15 if ma_signal == "BULLISH" else -0.15

    # Price momentum (last 5 candles)
    if len(closes) >= 5:
        price_change_5 = (closes.iloc[-1] - closes.iloc[-6]) / closes.iloc[-6] if len(closes) > 5 else 0
        momentum += np.clip(price_change_5 * 10, -0.3, 0.3)

    return {
        "rsi": round(float(rsi), 2),
        "rsi_signal": rsi_signal,
        "ma10": round(float(ma10), 4),
        "ma50": round(float(ma50), 4),
        "current_price": round(float(current_price), 4),
        "ma_signal": ma_signal,
        "volume_ratio": vol_ratio,
        "volume_trend": vol_trend,
        "momentum_score": round(float(np.clip(momentum, -1.0, 1.0)), 4),
    }


def _compute_rsi(series: pd.Series, period: int = 14) -> float:
    """Compute RSI for the last value in the series."""
    if len(series) < period + 1:
        return 50.0  # Neutral default

    delta = series.diff()
    gain = delta.clip(lower=0).rolling(window=period).mean()
    loss = (-delta.clip(upper=0)).rolling(window=period).mean()
    rs = gain / loss.replace(0, np.nan)
    rsi = 100 - (100 / (1 + rs))
    return float(rsi.iloc[-1]) if not pd.isna(rsi.iloc[-1]) else 50.0


def _rsi_signal(rsi: float) -> str:
    if rsi >= 70:
        return "OVERBOUGHT"
    elif rsi <= 30:
        return "OVERSOLD"
    return "NEUTRAL"


def _empty_indicators() -> Dict:
    return {
        "rsi": 50.0,
        "rsi_signal": "NEUTRAL",
        "ma10": 0.0,
        "ma50": 0.0,
        "current_price": 0.0,
        "ma_signal": "NEUTRAL",
        "volume_ratio": 1.0,
        "volume_trend": "NORMAL",
        "momentum_score": 0.0,
    }
