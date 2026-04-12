"""
Regime Detector — Layer 5 enhancement
======================================
Uses Hidden Markov Models (HMM) with 3 hidden states to classify the current
market regime:
    TRENDING_UP   — persistent bullish momentum
    TRENDING_DOWN — persistent bearish momentum
    RANGING       — sideways / low-volatility regime

Model is trained on rolling price returns + volume z-scores.
Falls back gracefully if hmmlearn is not installed.

Output used by prediction_engine.py to adjust prediction confidence:
    TRENDING_UP / TRENDING_DOWN → +5% confidence
    RANGING                     → −5% confidence
"""

import os
import math
import numpy as np
from typing import Dict, List, Optional, Tuple

_MODEL_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "models")
_REGIME_MODEL_PATH = os.path.join(_MODEL_DIR, "regime_hmm.pkl")

# Cached in-memory regime model (loaded once per process)
_regime_model = None
_regime_trained = False


# ── Regime labels ─────────────────────────────────────────────────────────────

_STATE_LABELS = {
    0: "RANGING",
    1: "TRENDING_UP",
    2: "TRENDING_DOWN",
}

# Regime → confidence modifier
_REGIME_MODIFIERS = {
    "TRENDING_UP":   +0.05,
    "TRENDING_DOWN": +0.05,   # directional trend is good for confidence regardless
    "RANGING":       -0.05,
    "UNKNOWN":        0.00,
}


def _extract_features(price_history: List[Dict]) -> Optional[np.ndarray]:
    """
    Extract 2-column feature matrix from price history:
      Col 0: standardized 1h return
      Col 1: standardized volume z-score
    Returns shape (n, 2) or None if insufficient data.
    """
    closes  = [float(b.get("close",  0) or 0) for b in price_history]
    volumes = [float(b.get("volume", 0) or 0) for b in price_history]

    if len(closes) < 20:
        return None

    # 1h returns
    returns = [(closes[i] - closes[i-1]) / (closes[i-1] + 1e-9)
               for i in range(1, len(closes))]
    volumes = volumes[1:]  # align with returns

    ret_arr  = np.array(returns,  dtype=np.float64)
    vol_arr  = np.array(volumes,  dtype=np.float64)

    # Standardize
    ret_std  = np.std(ret_arr)  or 1.0
    vol_mean = np.mean(vol_arr)
    vol_std  = np.std(vol_arr)  or 1.0

    ret_z  = (ret_arr - np.mean(ret_arr)) / ret_std
    vol_z  = (vol_arr - vol_mean)         / vol_std

    # Clip extremes
    ret_z = np.clip(ret_z, -4, 4)
    vol_z = np.clip(vol_z, -4, 4)

    return np.column_stack([ret_z, vol_z])


def _train_hmm(X: np.ndarray) -> object:
    """Train a GaussianHMM with 3 states on the feature matrix X."""
    from hmmlearn.hmm import GaussianHMM
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        model = GaussianHMM(
            n_components=3,
            covariance_type="full",
            n_iter=200,
            random_state=42,
            tol=1e-4,
        )
        model.fit(X)
    return model


def _label_states(model, X: np.ndarray) -> Dict[int, str]:
    """
    Assign semantic labels to HMM states by analyzing their mean returns.
    State with highest mean return → TRENDING_UP
    State with lowest  mean return → TRENDING_DOWN
    Remaining               → RANGING
    """
    states = model.predict(X)
    state_means = {}
    for s in range(model.n_components):
        mask = states == s
        if mask.sum() > 0:
            state_means[s] = float(np.mean(X[mask, 0]))  # col 0 = returns
        else:
            state_means[s] = 0.0

    sorted_states = sorted(state_means, key=state_means.get, reverse=True)
    labels = {}
    for rank, sid in enumerate(sorted_states):
        if rank == 0:
            labels[sid] = "TRENDING_UP"
        elif rank == len(sorted_states) - 1:
            labels[sid] = "TRENDING_DOWN"
        else:
            labels[sid] = "RANGING"
    return labels


def detect_regime(price_history: List[Dict]) -> Dict:
    """
    Detect the current market regime from price history.

    Returns:
        {
            regime: "TRENDING_UP" | "TRENDING_DOWN" | "RANGING" | "UNKNOWN",
            confidence_modifier: float  (-0.05 to +0.05),
            regime_probabilities: {TRENDING_UP: p, TRENDING_DOWN: p, RANGING: p},
            method: str
        }
    """
    global _regime_model, _regime_trained

    if not price_history or len(price_history) < 20:
        return _null_regime()

    X = _extract_features(price_history)
    if X is None or len(X) < 15:
        return _null_regime()

    try:
        from hmmlearn.hmm import GaussianHMM  # noqa — availability check
    except ImportError:
        # Graceful fallback: simple volatility-based regime
        return _fallback_regime(X)

    try:
        import joblib

        # Try to load cached model
        if not _regime_trained and os.path.exists(_REGIME_MODEL_PATH):
            try:
                cached = joblib.load(_REGIME_MODEL_PATH)
                _regime_model = cached["model"]
                _state_labels = cached["labels"]
                _regime_trained = True
            except Exception:
                pass

        # Train if needed (lightweight: ~20ms on 100 bars)
        if not _regime_trained or _regime_model is None:
            _regime_model = _train_hmm(X)
            _state_labels = _label_states(_regime_model, X)
            _regime_trained = True
            try:
                os.makedirs(_MODEL_DIR, exist_ok=True)
                joblib.dump({"model": _regime_model, "labels": _state_labels}, _REGIME_MODEL_PATH)
            except Exception:
                pass
        else:
            _state_labels = _label_states(_regime_model, X)

        # Predict current regime (use last 5 bars as context)
        context_len = min(len(X), 10)
        X_ctx = X[-context_len:]
        probs = _regime_model.predict_proba(X_ctx)   # shape (context_len, n_states)
        last_probs = probs[-1]                         # probabilities for most recent bar

        pred_state = int(np.argmax(last_probs))
        regime = _state_labels.get(pred_state, "RANGING")

        # Build labeled probability dict
        regime_probs = {}
        for sid, label in _state_labels.items():
            if sid < len(last_probs):
                regime_probs[label] = round(float(last_probs[sid]), 4)

        modifier = _REGIME_MODIFIERS.get(regime, 0.0)
        confidence_int = int(round(float(last_probs[pred_state]) * 100))

        print(f"[Regime] {regime} (p={confidence_int}%) modifier={modifier:+.2f}")

        return {
            "regime":                 regime,
            "confidence_modifier":    modifier,
            "regime_probabilities":   regime_probs,
            "regime_confidence":      confidence_int,
            "method":                 "hmm_gaussian",
        }

    except Exception as e:
        print(f"[Regime] HMM error: {e} → fallback")
        return _fallback_regime(X)


def _fallback_regime(X: np.ndarray) -> Dict:
    """
    Volatility-based regime without HMM.
    High vol → RANGING; sustained positive/negative returns → TRENDING.
    """
    try:
        ret = X[-20:, 0]   # last 20 standardized returns
        vol = float(np.std(ret))
        mean_ret = float(np.mean(ret))

        if vol > 1.5:
            regime = "RANGING"
        elif mean_ret > 0.3:
            regime = "TRENDING_UP"
        elif mean_ret < -0.3:
            regime = "TRENDING_DOWN"
        else:
            regime = "RANGING"

        return {
            "regime":              regime,
            "confidence_modifier": _REGIME_MODIFIERS.get(regime, 0.0),
            "regime_probabilities": {},
            "regime_confidence": 50,
            "method":              "volatility_fallback",
        }
    except Exception:
        return _null_regime()


def _null_regime() -> Dict:
    return {
        "regime":                "UNKNOWN",
        "confidence_modifier":   0.0,
        "regime_probabilities":  {},
        "regime_confidence":     0,
        "method":                "none",
    }
