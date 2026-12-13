"""
Explainability Service — Layer 7 (XAI) — v2
Provides SHAP-based feature attribution for XGBoost predictions
and keyword-level attention maps from sentiment analysis.

v2 Additions:
  - Temporal SHAP: rolling SHAP over last 5 prediction windows
  - Feature interaction effects: SHAP interaction for top-2 pairs
  - Causality confidence bands mentioned in explanation text
  - Falls back gracefully if SHAP or data unavailable
"""

import numpy as np
from typing import Dict, List, Optional
import collections

# ── SHAP explainer cache (one TreeExplainer per XGB model) ───────────────────
# Building a TreeExplainer takes ~30-50ms; cache it so every request reuses it.
_shap_cache: Dict[str, object] = {}

# Temporal SHAP rolling history: {timeframe → deque of shap_dicts}
_TEMPORAL_HISTORY_LEN = 5
_temporal_shap_history: Dict[str, collections.deque] = {}


def get_cached_explainer(tf: str, model):
    """Return a cached shap.TreeExplainer for the given timeframe model."""
    if tf not in _shap_cache or _shap_cache[tf]["model_id"] != id(model):
        import shap
        _shap_cache[tf] = {
            "explainer": shap.TreeExplainer(model),
            "model_id": id(model),
        }
    return _shap_cache[tf]["explainer"]


def invalidate_shap_cache():
    """Call after retraining so stale explainers are rebuilt on next request."""
    _shap_cache.clear()


# Feature names matching the 36-dim feature vector in ml_model.py (v7)
# Features 1-26: original + v5 price-action; Features 27-36: v7 engineered signals
FEATURE_NAMES = [
    "sentiment_score",
    "post_count",
    "agreement_ratio",
    "rsi",
    "macd_histogram",
    "bollinger_pct_b",
    "stochastic_k",
    "volume_ratio",
    "ma_signal",
    "fundamentals_score",
    "beta",
    "news_sentiment",
    "momentum_score",
    "causality_score",
    "ultimatum_score",
    "entity_count",
    "risk_tier_enc",
    "noise_score",
    # v4 temporal features
    "hour_sin",
    "hour_cos",
    "dow_sin",
    "dow_cos",
    # v5 price-action features
    "ret_1h",
    "ret_4h",
    "atr_norm",
    "spread_norm",
    # v7 engineered features
    "williams_r",
    "obv_slope",
    "vwap_deviation",
    "roc_10",
    "vol_regime",
    "hi52_distance",
    "gap_signal",
    "ema_cross",
    "sentiment_delta",
    "source_diversity",
]


def _native_xgb_treeshap(model, feature_vector: List[float]) -> Optional[Dict]:
    """Compute exact C++ TreeSHAP contributions via XGBoost pred_contribs (zero shap/numba RAM)."""
    try:
        import xgboost as xgb
        X = np.array([feature_vector], dtype=np.float32)
        dmat = xgb.DMatrix(X)
        contribs = model.get_booster().predict(dmat, pred_contribs=True)
        # Multi-class shape: (1, n_classes, n_features + 1) -> class 2 = UP
        if isinstance(contribs, np.ndarray) and contribs.ndim == 3 and contribs.shape[1] >= 3:
            up_row = contribs[0, 2, :]
        elif isinstance(contribs, np.ndarray) and contribs.ndim == 2:
            up_row = contribs[0, :]
        else:
            return None

        vals = up_row[:-1]
        base_val = float(up_row[-1])
        n = min(len(FEATURE_NAMES), len(vals))
        shap_dict = {FEATURE_NAMES[i]: round(float(vals[i]), 5) for i in range(n)}
        sorted_feats = sorted(shap_dict.items(), key=lambda x: abs(x[1]), reverse=True)
        return {
            "shap_values": shap_dict,
            "top_positive_features": [f for f, v in sorted_feats if v > 0][:3],
            "top_negative_features": [f for f, v in sorted_feats if v < 0][:3],
            "base_value": round(base_val, 5),
            "method": "xgb_native_treeshap",
        }
    except Exception:
        return None


def compute_shap_values(
    model,
    feature_vector: List[float],
    timeframe: str = "1h",
) -> Dict:
    """
    Compute SHAP values for a single prediction.

    Args:
        model: Trained XGBoost model
        feature_vector: 18-dim feature vector
        timeframe: "1h" | "4h" | "24h"

    Returns:
        {
            shap_values: Dict[str, float],   # feature -> shap contribution
            top_positive: List[str],          # features pushing pred UP
            top_negative: List[str],          # features pushing pred DOWN
            base_value: float,
            method: str,
        }
    """
    if model is None:
        return _fallback_attribution(feature_vector)

    from services.ml_model import is_low_memory_mode
    if is_low_memory_mode():
        native = _native_xgb_treeshap(model, feature_vector)
        return native if native is not None else _fallback_attribution(feature_vector)

    try:
        X = np.array([feature_vector], dtype=np.float32)
        explainer = get_cached_explainer(timeframe, model)
        shap_vals = explainer.shap_values(X)   # shape (1, 22, 3) for XGBoost multi-class

        # XGBoost SHAP for multi-class → ndarray (samples, features, classes)
        # Class order: 0=DOWN, 1=STABLE, 2=UP — we attribute to UP class
        if isinstance(shap_vals, np.ndarray) and shap_vals.ndim == 3:
            up_shap = shap_vals[0, :, 2]          # UP class, first sample
        elif isinstance(shap_vals, list) and len(shap_vals) >= 3:
            up_shap = np.array(shap_vals[2][0])   # legacy list-of-arrays format
        else:
            up_shap = np.array(shap_vals[0]) if isinstance(shap_vals, list) else shap_vals[0]

        # Map to feature names (handle length mismatch gracefully)
        n = min(len(FEATURE_NAMES), len(up_shap))
        shap_dict = {
            FEATURE_NAMES[i]: round(float(up_shap[i]), 5)
            for i in range(n)
        }

        sorted_feats = sorted(shap_dict.items(), key=lambda x: abs(x[1]), reverse=True)
        top_positive = [f for f, v in sorted_feats if v > 0][:3]
        top_negative = [f for f, v in sorted_feats if v < 0][:3]

        ev = explainer.expected_value
        if isinstance(ev, (list, np.ndarray)):
            # expected_value[2] = UP class base rate
            base_val = float(ev[2]) if len(ev) > 2 else float(ev[0])
        else:
            base_val = float(ev)

        return {
            "shap_values": shap_dict,
            "top_positive_features": top_positive,
            "top_negative_features": top_negative,
            "base_value": round(base_val, 5),
            "method": "shap_treexplainer",
        }

    except ImportError:
        native = _native_xgb_treeshap(model, feature_vector)
        return native if native is not None else _fallback_attribution(feature_vector)
    except Exception as e:
        print(f"[Explainability] SHAP error: {e}")
        native = _native_xgb_treeshap(model, feature_vector)
        return native if native is not None else _fallback_attribution(feature_vector)


def compute_temporal_shap(
    model,
    feature_vector: List[float],
    timeframe: str,
) -> List[Dict]:
    """
    Build a rolling temporal SHAP history.
    Stores the last _TEMPORAL_HISTORY_LEN SHAP snapshots per timeframe.

    Returns a list of {step, feature_impacts} where step=0 is oldest.
    Useful for showing whether a signal driver is strengthening or weakening.
    """
    # Update rolling history
    if timeframe not in _temporal_shap_history:
        _temporal_shap_history[timeframe] = collections.deque(
            maxlen=_TEMPORAL_HISTORY_LEN
        )

    shap_result = compute_shap_values(model, feature_vector, timeframe)
    shap_vals = shap_result.get("shap_values", {})

    # Store top-4 feature snapshot
    snapshot = {
        feat: val
        for feat, val in sorted(shap_vals.items(), key=lambda x: abs(x[1]), reverse=True)[:4]
    }
    _temporal_shap_history[timeframe].append(snapshot)

    return [
        {"step": i, "feature_impacts": snap}
        for i, snap in enumerate(_temporal_shap_history[timeframe])
    ]


def compute_shap_interactions(
    model,
    feature_vector: List[float],
    timeframe: str,
) -> List[Dict]:
    """
    Compute approximate SHAP interaction effects for top-2 features.
    Uses SHAP interaction values (TreeExplainer.shap_interaction_values).
    Falls back to product of individual SHAP values as an approximation.

    Returns:
        [{feat_a, feat_b, interaction_value, direction}]
    """
    if model is None:
        return []
    try:
        from services.ml_model import is_low_memory_mode
        if not is_low_memory_mode():
            import shap
            X = np.array([feature_vector], dtype=np.float32)
            explainer = get_cached_explainer(timeframe, model)

            # Try native interaction values
            try:
                interactions = explainer.shap_interaction_values(X)
                # Shape: (1, n_features, n_features, n_classes) or (1, n, n) for binary
                if isinstance(interactions, np.ndarray):
                    if interactions.ndim == 4:
                        ia = interactions[0, :, :, 2]  # UP class
                    elif interactions.ndim == 3:
                        ia = interactions[0, :, :]     # first sample
                    else:
                        raise ValueError("Unexpected interaction shape")

                    n = min(len(FEATURE_NAMES), ia.shape[0])
                    # Find top-2 off-diagonal interactions
                    results = []
                    seen = set()
                    for i in range(n):
                        for j in range(i+1, n):
                            val = float(ia[i, j])
                            if abs(val) > 0.001:
                                pair = (FEATURE_NAMES[i], FEATURE_NAMES[j])
                                if pair not in seen:
                                    seen.add(pair)
                                    results.append({
                                        "feat_a": FEATURE_NAMES[i],
                                        "feat_b": FEATURE_NAMES[j],
                                        "interaction_value": round(val, 5),
                                        "direction": "SYNERGISTIC" if val > 0 else "ANTAGONISTIC",
                                    })
                    return sorted(results, key=lambda x: abs(x["interaction_value"]), reverse=True)[:5]
            except Exception:
                pass  # fall through to product approximation

        # Product approximation (also handles low-memory / lite mode without shap)
        shap_result = compute_shap_values(model, feature_vector, timeframe)
        shap_vals = shap_result.get("shap_values", {})
        sorted_feats = sorted(shap_vals.items(), key=lambda x: abs(x[1]), reverse=True)
        interactions = []
        for i, (fa, va) in enumerate(sorted_feats[:5]):
            for (fb, vb) in sorted_feats[i+1:5]:
                approx = round(va * vb, 6)
                if abs(approx) > 1e-6:
                    interactions.append({
                        "feat_a": fa, "feat_b": fb,
                        "interaction_value": approx,
                        "direction": "SYNERGISTIC" if approx > 0 else "ANTAGONISTIC",
                    })
        return sorted(interactions, key=lambda x: abs(x["interaction_value"]), reverse=True)[:5]

    except Exception:
        return []


def compute_attention_highlights(posts: List[Dict]) -> List[Dict]:
    """
    Generate attention highlights — key phrases that drove sentiment.
    Highlights words from the highest-credibility posts that contain
    high-impact financial keywords.

    Returns list of {phrase, sentiment_impact, source, credibility}
    """
    # High-impact financial keywords and their directional weight
    KEYWORD_WEIGHTS = {
        "record earnings": 0.8, "beats expectations": 0.7, "strong growth": 0.6,
        "exceeds": 0.5, "partnership": 0.4, "acquisition": 0.5, "innovation": 0.4,
        "miss": -0.6, "below expectations": -0.7, "investigation": -0.7,
        "lawsuit": -0.6, "recall": -0.5, "fine": -0.4, "layoff": -0.5,
        "bankruptcy": -0.9, "fraud": -0.9, "hack": -0.7, "breach": -0.6,
        "tariff": -0.5, "sanction": -0.7, "ultimatum": -0.6, "threat": -0.5,
        "rate hike": -0.5, "rate cut": 0.6, "stimulus": 0.6, "bailout": 0.4,
        "dividend": 0.4, "buyback": 0.5, "split": 0.4, "ipo": 0.5,
    }

    highlights = []
    for post in sorted(posts, key=lambda p: p.get("authority", {}).get("credibility_score", 0), reverse=True)[:10]:
        text = post.get("text", "").lower()
        credibility = post.get("authority", {}).get("credibility_score", 0.5)
        source = post.get("source", post.get("author", "Unknown"))

        for kw, weight in KEYWORD_WEIGHTS.items():
            if kw in text:
                highlights.append({
                    "phrase": kw,
                    "sentiment_impact": round(weight * credibility, 3),
                    "source": source,
                    "credibility": credibility,
                    "direction": "BULLISH" if weight > 0 else "BEARISH",
                })

    # Deduplicate by phrase and sort by abs impact
    seen = set()
    unique = []
    for h in sorted(highlights, key=lambda x: abs(x["sentiment_impact"]), reverse=True):
        if h["phrase"] not in seen:
            seen.add(h["phrase"])
            unique.append(h)

    return unique[:10]


def generate_explanation_summary(
    shap_result: Dict,
    attention: List[Dict],
    causality: Dict,
    tf: str,
) -> str:
    """
    Generate a human-readable explanation of why the model made its prediction.
    Includes causality confidence bands (CI) if available from v3 Granger.
    """
    lines = []

    top_pos = shap_result.get("top_positive_features", [])
    top_neg = shap_result.get("top_negative_features", [])

    if top_pos:
        pos_str = ", ".join(f.replace("_", " ") for f in top_pos[:2])
        lines.append(f"[{tf}] Bullish signals driven by: {pos_str}")

    if top_neg:
        neg_str = ", ".join(f.replace("_", " ") for f in top_neg[:2])
        lines.append(f"[{tf}] Bearish pressure from: {neg_str}")

    if causality.get("significant"):
        lag  = causality.get("lag_hours", 1)
        p    = causality.get("p_value", 1)
        te   = causality.get("te_score")
        ci_l = causality.get("causality_ci_low")
        ci_h = causality.get("causality_ci_high")
        consist = causality.get("consistency_score")

        causal_str = f"Granger causality confirmed (p={p:.3f}, lag={lag}h)"
        if te is not None and te > 0.05:
            causal_str += f", TE={te:.2f}"
        if consist is not None:
            causal_str += f", consistency={consist:.0%}"
        if ci_l is not None and ci_h is not None and ci_h > 0:
            causal_str += f", CI=[{ci_l:.2f},{ci_h:.2f}]"
        causal_str += " — news historically moves this price"
        lines.append(causal_str)

    if attention:
        top_highlight = attention[0]
        lines.append(f"Key phrase: '{top_highlight['phrase']}' from {top_highlight['source']} ({top_highlight['direction']})")

    return " | ".join(lines) if lines else "Insufficient data for explanation"


def _fallback_attribution(feature_vector: List[float]) -> Dict:
    """
    Feature-importance proxy when SHAP is unavailable.
    Uses absolute feature values as approximate attribution.
    """
    n = min(len(FEATURE_NAMES), len(feature_vector))

    # Predefined importance weights (based on typical XGBoost training)
    importance_weights = {
        "sentiment_score": 0.20,
        "causality_score": 0.15,
        "rsi": 0.12,
        "momentum_score": 0.10,
        "macd_histogram": 0.09,
        "ma_signal": 0.08,
        "ultimatum_score": 0.07,
        "news_sentiment": 0.06,
        "fundamentals_score": 0.05,
        "volume_ratio": 0.04,
        "agreement_ratio": 0.04,
        "bollinger_pct_b": 0.00,
        "post_count": 0.00,
        "stochastic_k": 0.00,
        "beta": 0.00,
        "entity_count": 0.00,
        "risk_tier_enc": 0.00,
        "noise_score": 0.00,
        # v4 temporal features
        "hour_sin": 0.02,
        "hour_cos": 0.02,
        "dow_sin": 0.03,
        "dow_cos": 0.03,
        # v5 price-action features
        "ret_1h":     0.06,
        "ret_4h":     0.05,
        "atr_norm":   0.03,
        "spread_norm":0.02,
        # v7 engineered features
        "williams_r":     0.04,
        "obv_slope":       0.03,
        "vwap_deviation":  0.04,
        "roc_10":          0.03,
        "vol_regime":      0.03,
        "hi52_distance":   0.02,
        "gap_signal":      0.03,
        "ema_cross":       0.04,
        "sentiment_delta": 0.03,
        "source_diversity":0.01,
    }

    shap_dict = {}
    for i in range(n):
        feat = FEATURE_NAMES[i]
        value = float(feature_vector[i])
        weight = importance_weights.get(feat, 0.01)
        # Approximate SHAP = feature_value * importance_weight
        shap_dict[feat] = round(value * weight, 5)

    sorted_feats = sorted(shap_dict.items(), key=lambda x: abs(x[1]), reverse=True)
    top_pos = [f for f, v in sorted_feats if v > 0][:3]
    top_neg = [f for f, v in sorted_feats if v < 0][:3]

    return {
        "shap_values": shap_dict,
        "top_positive_features": top_pos,
        "top_negative_features": top_neg,
        "base_value": 0.33,
        "method": "importance_fallback",
    }
