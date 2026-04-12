"""
Technical Indicators Service — Enhanced v2
Computes RSI, MACD, Bollinger Bands, Stochastic, OBV, Moving Averages,
Volume Trend, ATR-14, and ADX-14 from OHLCV data.
"""

import pandas as pd
import numpy as np
from typing import List, Dict


def compute_indicators(price_history: List[Dict]) -> Dict:
    """
    Compute full technical indicator suite from OHLCV price history.
    Returns a dict of indicator values, signals, and a composite momentum_score.
    """
    if len(price_history) < 10:
        return _empty_indicators()

    df = pd.DataFrame(price_history)
    df["close"] = pd.to_numeric(df["close"], errors="coerce")
    df["high"] = pd.to_numeric(df.get("high", df["close"]), errors="coerce")
    df["low"] = pd.to_numeric(df.get("low", df["close"]), errors="coerce")
    df["volume"] = pd.to_numeric(df["volume"], errors="coerce").fillna(0)
    df = df.dropna(subset=["close"]).reset_index(drop=True)

    closes = df["close"]
    highs = df["high"] if "high" in df.columns else closes
    lows = df["low"] if "low" in df.columns else closes
    volumes = df["volume"]

    n = len(closes)

    # ── RSI (14-period) ───────────────────────────────────────────────────────
    rsi = _compute_rsi(closes, period=14)
    rsi_signal = _rsi_signal(rsi)

    # ── Moving Averages ────────────────────────────────────────────────────────
    ma10 = float(closes.rolling(window=min(10, n)).mean().iloc[-1])
    ma50 = float(closes.rolling(window=min(50, n)).mean().iloc[-1])
    current_price = float(closes.iloc[-1])

    if current_price > ma10 > ma50:
        ma_signal = "BULLISH"
    elif current_price < ma10 < ma50:
        ma_signal = "BEARISH"
    else:
        ma_signal = "NEUTRAL"

    # ── MACD (12/26/9 EMA) ────────────────────────────────────────────────────
    macd_line, signal_line, macd_hist = _compute_macd(closes)
    macd_crossover = "BULLISH" if macd_hist > 0 else ("BEARISH" if macd_hist < 0 else "NEUTRAL")

    # ── Bollinger Bands (20-period, 2σ) ───────────────────────────────────────
    bb_upper, bb_mid, bb_lower, bb_pct_b = _compute_bollinger(closes, window=min(20, n))
    if bb_pct_b < 0.2:
        bb_signal = "OVERSOLD"      # near lower band → potential bounce
    elif bb_pct_b > 0.8:
        bb_signal = "OVERBOUGHT"    # near upper band → potential reversal
    else:
        bb_signal = "NEUTRAL"

    # ── Stochastic Oscillator (14/3) ──────────────────────────────────────────
    stoch_k, stoch_d = _compute_stochastic(highs, lows, closes, k_period=min(14, n), d_period=3)
    if stoch_k < 20:
        stoch_signal = "OVERSOLD"
    elif stoch_k > 80:
        stoch_signal = "OVERBOUGHT"
    else:
        stoch_signal = "NEUTRAL"

    # ── OBV (On-Balance Volume) ────────────────────────────────────────────────
    obv_trend = _compute_obv_trend(closes, volumes)

    # ── Volume Trend ───────────────────────────────────────────────────────────
    recent_vol = float(volumes.iloc[-5:].mean()) if n >= 5 else float(volumes.mean())
    avg_vol = float(volumes.mean())
    vol_ratio = round(recent_vol / avg_vol, 2) if avg_vol > 0 else 1.0
    vol_trend = "HIGH" if vol_ratio > 1.3 else ("LOW" if vol_ratio < 0.7 else "NORMAL")

    # ── ATR-14 (Average True Range) ───────────────────────────────────────────
    atr = _compute_atr(highs, lows, closes, period=min(14, n))

    # ── ADX-14 (Average Directional Index) ────────────────────────────────────
    adx, adx_signal = _compute_adx(highs, lows, closes, period=min(14, n))

    # ── Composite Momentum Score (-1 to +1) ────────────────────────────────────
    momentum = 0.0

    # RSI contribution (weight 0.15)
    if rsi_signal == "OVERSOLD":
        momentum += 0.15
    elif rsi_signal == "OVERBOUGHT":
        momentum -= 0.15

    # MA contribution (weight 0.25)
    if ma_signal == "BULLISH":
        momentum += 0.25
    elif ma_signal == "BEARISH":
        momentum -= 0.25

    # MACD contribution (weight 0.25) — scaled by histogram magnitude
    macd_strength = float(np.clip(macd_hist * 50, -0.25, 0.25))
    momentum += macd_strength

    # Bollinger contribution (weight 0.15)
    if bb_signal == "OVERSOLD":
        momentum += 0.15
    elif bb_signal == "OVERBOUGHT":
        momentum -= 0.15

    # Stochastic contribution (weight 0.10)
    if stoch_signal == "OVERSOLD":
        momentum += 0.10
    elif stoch_signal == "OVERBOUGHT":
        momentum -= 0.10

    # OBV trend contribution (weight 0.10)
    if obv_trend == "RISING":
        momentum += 0.10
    elif obv_trend == "FALLING":
        momentum -= 0.10

    # Volume amplifier
    if vol_trend == "HIGH":
        momentum *= 1.2

    # Short-term price momentum (last 5 candles, weight 0.15)
    if n >= 6:
        price_change_5 = (float(closes.iloc[-1]) - float(closes.iloc[-6])) / float(closes.iloc[-6])
        momentum += float(np.clip(price_change_5 * 8, -0.15, 0.15))

    momentum_score = round(float(np.clip(momentum, -1.0, 1.0)), 4)

    return {
        # Core
        "rsi": round(rsi, 2),
        "rsi_signal": rsi_signal,
        "ma10": round(ma10, 4),
        "ma50": round(ma50, 4),
        "current_price": round(current_price, 4),
        "ma_signal": ma_signal,
        "volume_ratio": vol_ratio,
        "volume_trend": vol_trend,
        "momentum_score": momentum_score,
        # MACD
        "macd": {
            "macd_line": round(float(macd_line), 4),
            "signal_line": round(float(signal_line), 4),
            "histogram": round(float(macd_hist), 4),
            "crossover": macd_crossover,
        },
        # Bollinger Bands
        "bollinger_bands": {
            "upper": round(float(bb_upper), 4),
            "middle": round(float(bb_mid), 4),
            "lower": round(float(bb_lower), 4),
            "pct_b": round(float(bb_pct_b), 4),
            "signal": bb_signal,
        },
        # Stochastic
        "stochastic": {
            "k": round(float(stoch_k), 2),
            "d": round(float(stoch_d), 2),
            "signal": stoch_signal,
        },
        # OBV
        "obv_trend": obv_trend,
        # ATR (Average True Range)
        "atr": round(float(atr), 4),
        # ADX (Average Directional Index — trend strength)
        "adx": round(float(adx), 2),
        "adx_signal": adx_signal,
    }


# ── Indicator Computations ─────────────────────────────────────────────────────

def _compute_rsi(series: pd.Series, period: int = 14) -> float:
    if len(series) < period + 1:
        return 50.0
    delta = series.diff()
    gain = delta.clip(lower=0).rolling(window=period).mean()
    loss = (-delta.clip(upper=0)).rolling(window=period).mean()
    rs = gain / loss.replace(0, np.nan)
    rsi = 100 - (100 / (1 + rs))
    val = rsi.iloc[-1]
    return float(val) if not pd.isna(val) else 50.0


def _compute_macd(closes: pd.Series, fast: int = 12, slow: int = 26, signal: int = 9):
    """Returns (macd_line, signal_line, histogram) for latest candle."""
    n = len(closes)
    fast = min(fast, n)
    slow = min(slow, n)
    signal = min(signal, n)

    ema_fast = closes.ewm(span=fast, adjust=False).mean()
    ema_slow = closes.ewm(span=slow, adjust=False).mean()
    macd_line = ema_fast - ema_slow
    signal_line = macd_line.ewm(span=signal, adjust=False).mean()
    histogram = macd_line - signal_line

    return float(macd_line.iloc[-1]), float(signal_line.iloc[-1]), float(histogram.iloc[-1])


def _compute_bollinger(closes: pd.Series, window: int = 20, num_std: float = 2.0):
    """Returns (upper, middle, lower, %B) for latest candle."""
    rolling_mean = closes.rolling(window=window).mean()
    rolling_std = closes.rolling(window=window).std()

    upper = rolling_mean + (rolling_std * num_std)
    lower = rolling_mean - (rolling_std * num_std)

    u = float(upper.iloc[-1]) if not pd.isna(upper.iloc[-1]) else float(closes.iloc[-1]) * 1.02
    m = float(rolling_mean.iloc[-1]) if not pd.isna(rolling_mean.iloc[-1]) else float(closes.iloc[-1])
    l = float(lower.iloc[-1]) if not pd.isna(lower.iloc[-1]) else float(closes.iloc[-1]) * 0.98
    price = float(closes.iloc[-1])

    band_width = u - l
    pct_b = (price - l) / band_width if band_width > 0 else 0.5
    pct_b = float(np.clip(pct_b, 0.0, 1.0))

    return u, m, l, pct_b


def _compute_stochastic(highs: pd.Series, lows: pd.Series, closes: pd.Series,
                         k_period: int = 14, d_period: int = 3):
    """Returns (fast %K, %D) for latest candle."""
    lowest_low = lows.rolling(window=k_period).min()
    highest_high = highs.rolling(window=k_period).max()
    denom = highest_high - lowest_low

    stoch_k = 100 * (closes - lowest_low) / denom.replace(0, np.nan)
    stoch_k = stoch_k.fillna(50)
    stoch_d = stoch_k.rolling(window=d_period).mean()

    k = float(stoch_k.iloc[-1]) if not pd.isna(stoch_k.iloc[-1]) else 50.0
    d = float(stoch_d.iloc[-1]) if not pd.isna(stoch_d.iloc[-1]) else 50.0
    return k, d


def _compute_obv_trend(closes: pd.Series, volumes: pd.Series) -> str:
    """Compute OBV and return trend: RISING / FALLING / NEUTRAL."""
    obv = [0.0]
    for i in range(1, len(closes)):
        if closes.iloc[i] > closes.iloc[i - 1]:
            obv.append(obv[-1] + float(volumes.iloc[i]))
        elif closes.iloc[i] < closes.iloc[i - 1]:
            obv.append(obv[-1] - float(volumes.iloc[i]))
        else:
            obv.append(obv[-1])

    if len(obv) < 5:
        return "NEUTRAL"

    recent_obv = obv[-5:]
    slope = (recent_obv[-1] - recent_obv[0]) / (abs(recent_obv[0]) + 1)
    if slope > 0.02:
        return "RISING"
    elif slope < -0.02:
        return "FALLING"
    return "NEUTRAL"


def _rsi_signal(rsi: float) -> str:
    if rsi >= 70:
        return "OVERBOUGHT"
    elif rsi <= 30:
        return "OVERSOLD"
    return "NEUTRAL"


def _compute_atr(highs: pd.Series, lows: pd.Series, closes: pd.Series,
                 period: int = 14) -> float:
    """
    True Range = max(H-L, |H-prev_C|, |L-prev_C|)
    ATR = Wilder's smoothed average of TR over `period` bars.
    Returns ATR as a dollar value (same units as price).
    """
    prev_closes = closes.shift(1)
    tr = pd.concat([
        highs - lows,
        (highs - prev_closes).abs(),
        (lows  - prev_closes).abs(),
    ], axis=1).max(axis=1)
    atr_series = tr.ewm(alpha=1 / period, adjust=False).mean()
    val = float(atr_series.iloc[-1])
    return val if not np.isnan(val) else 0.0


def _compute_adx(highs: pd.Series, lows: pd.Series, closes: pd.Series,
                 period: int = 14) -> tuple:
    """
    Average Directional Index (Wilder, 1978).
    Returns (adx_value, signal_string).
      adx >= 25 → TRENDING
      adx < 20  → RANGING
      otherwise → NEUTRAL
    """
    prev_highs  = highs.shift(1)
    prev_lows   = lows.shift(1)
    prev_closes = closes.shift(1)

    # Directional movement
    plus_dm  = (highs - prev_highs).clip(lower=0)
    minus_dm = (prev_lows - lows).clip(lower=0)
    # Where both are positive, keep only the larger one
    mask = plus_dm >= minus_dm
    plus_dm  = plus_dm.where(mask,  0.0)
    minus_dm = minus_dm.where(~mask, 0.0)

    # True Range
    tr = pd.concat([
        highs - lows,
        (highs - prev_closes).abs(),
        (lows  - prev_closes).abs(),
    ], axis=1).max(axis=1)

    # Wilder smoothing
    alpha = 1 / period
    atr_s    = tr.ewm(alpha=alpha, adjust=False).mean()
    plus_di  = 100 * plus_dm.ewm(alpha=alpha, adjust=False).mean()  / atr_s.replace(0, np.nan)
    minus_di = 100 * minus_dm.ewm(alpha=alpha, adjust=False).mean() / atr_s.replace(0, np.nan)

    dx = (100 * (plus_di - minus_di).abs() / (plus_di + minus_di).replace(0, np.nan)).fillna(0)
    adx_series = dx.ewm(alpha=alpha, adjust=False).mean()

    adx_val = float(adx_series.iloc[-1])
    if np.isnan(adx_val):
        adx_val = 20.0

    if adx_val >= 25:
        signal = "TRENDING"
    elif adx_val < 20:
        signal = "RANGING"
    else:
        signal = "NEUTRAL"

    return adx_val, signal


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
        "macd": {"macd_line": 0.0, "signal_line": 0.0, "histogram": 0.0, "crossover": "NEUTRAL"},
        "bollinger_bands": {"upper": 0.0, "middle": 0.0, "lower": 0.0, "pct_b": 0.5, "signal": "NEUTRAL"},
        "stochastic": {"k": 50.0, "d": 50.0, "signal": "NEUTRAL"},
        "obv_trend": "NEUTRAL",
        "atr": 0.0,
        "adx": 20.0,
        "adx_signal": "NEUTRAL",
    }
