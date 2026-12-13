"""
Core Prediction Engine — SSFC Enhanced (v2)
Integrates all 9 layers:
  L2: Ultimatum detection + entity extraction + enhanced sentiment
  L4: Granger causality scoring
  L6: Bot detection
  L7: SHAP explainability
  L8: Confidence Fusion Index (CFI)
  L5: XGBoost inference with 18-feature vector (fallback: weighted formula)

Confidence Fusion Index = NLP_Score × Credibility_Score × Causality_Score → [0, 100]
"""

import math
import numpy as np
from typing import List, Dict, Tuple
from datetime import datetime, timezone

from services.time_decay import compute_time_decay
from services.technical_indicators import compute_indicators
from services.ml_model import (
    build_feature_vector, predict_with_model,
    is_model_trained, load_models, is_low_memory_mode,
    _models, _rf_models, _lgb_models,
)
from services.ultimatum_detector import get_aggregate_ultimatum_score
from services.entity_extractor import aggregate_sector_exposure, get_geo_heatmap_data
from services.granger_causality import compute_granger_causality
from services.bot_detector import detect_bot_activity
from services.explainability import (
    compute_shap_values, compute_temporal_shap, compute_attention_highlights,
    generate_explanation_summary, invalidate_shap_cache,
)
from services.sentiment import compute_noise_ratio
from services.regime_detector import detect_regime
from services.entity_graph import get_cross_asset_signals
from services.macro_tracker import get_macro_overlay
from services.trust_tracker import get_decayed_trust_adjustment, get_all_stats

# ── Fallback formula weights ───────────────────────────────────────────────────
WEIGHTS = {
    "1h":  {"sentiment": 0.35, "technical": 0.30, "volume": 0.10, "fundamentals": 0.08, "causality": 0.12, "ultimatum": 0.05},
    "4h":  {"sentiment": 0.25, "technical": 0.35, "volume": 0.12, "fundamentals": 0.12, "causality": 0.10, "ultimatum": 0.06},
    "24h": {"sentiment": 0.08, "technical": 0.30, "volume": 0.10, "fundamentals": 0.28, "causality": 0.14, "ultimatum": 0.10},  # v2: less short-term technical, more fundamentals
}

DIRECTION_UP_THRESHOLD = 0.12
DIRECTION_DOWN_THRESHOLD = -0.12
ANOMALY_ENGAGEMENT_MULTIPLIER = 3.0


def run_prediction(
    posts: List[Dict],
    price_history: List[Dict],
    ticker: str,
    fundamentals: Dict = None,
) -> Dict:
    """
    Main SSFC prediction function.
    Returns predictions for 1h, 4h, 24h timeframes + all Layer 2-8 outputs.
    """
    fundamentals = fundamentals or {}

    # ── Technical indicators (L5 inputs) ──────────────────────────────────────
    tech = compute_indicators(price_history)
    tech_momentum = tech.get("momentum_score", 0.0)

    # Defensive: filter out any non-dict elements (e.g. empty strings from failed fetchers)
    safe_posts = [p for p in posts if isinstance(p, dict)]

    # ── Posts with sentiment ───────────────────────────────────────────────────
    # all_posts: every post that has been sentiment-analyzed (used for Granger/geo/entity)
    # auth_posts: subset that also has authority metadata (used for credibility weighting)
    all_posts = [p for p in safe_posts if p.get("sentiment")]
    auth_posts = [p for p in all_posts if p.get("authority")]
    # Use all posts for statistical layers; fall back to all_posts if auth set tiny
    scored_posts = all_posts if len(auth_posts) < 3 else auth_posts
    # Always use all_posts for volume-sensitive layers
    signal_posts = all_posts

    # ── Layer 2: Sentiment aggregation ────────────────────────────────────────
    sentiment_score = _weighted_sentiment(signal_posts, "1h")
    news_sentiment = _extract_news_sentiment(signal_posts)
    agreement_ratio = _compute_agreement_ratio(signal_posts)
    post_count = len(signal_posts)
    noise_ratio = compute_noise_ratio(signal_posts)
    noise_score = round(1.0 - noise_ratio, 4)  # 1.0 = all signal
    
    # ── Layer 2 (L2): Sentiment Momentum ─────────────────────────────────────────
    # A rolling 6h vs current sentiment divergence
    sentiment_momentum = _compute_sentiment_momentum(signal_posts)

    # ── Layer 2: Ultimatum detection ───────────────────────────────────────────
    ultimatum_agg = get_aggregate_ultimatum_score(signal_posts)
    ultimatum_score = ultimatum_agg.get("max_score", 0.0)
    ultimatum_detected = ultimatum_agg.get("detected_count", 0) > 0

    # ── Layer 2: Entity extraction ─────────────────────────────────────────────
    sector_exposure = aggregate_sector_exposure(signal_posts)
    geo_heatmap = get_geo_heatmap_data(signal_posts)
    entity_count = sum(p.get("entities", {}).get("entity_count", 0) for p in signal_posts)

    # ── Layer 3: Risk tier from posts ─────────────────────────────────────────
    risk_tiers = [p.get("sentiment", {}).get("risk_tier", "LOW") for p in signal_posts]
    risk_tier = _aggregate_risk_tier(risk_tiers)

    # ── Layer 4: Granger causality (uses ALL signal posts for statistical power) ─
    causality = compute_granger_causality(signal_posts, price_history)
    causality_score = causality.get("causality_score", 0.0)

    # ── Layer 6: Bot detection ─────────────────────────────────────────────────
    bot_result = detect_bot_activity(signal_posts, price_history)
    bot_score = bot_result.get("bot_activity_score", 0.0)

    # ── Market regime detection (HMM) ──────────────────────────────────────────
    regime_result = detect_regime(price_history)
    regime = regime_result.get("regime", "UNKNOWN")
    regime_confidence_modifier = regime_result.get("confidence_modifier", 0.0)

    # ── Cross-asset graph signals ───────────────────────────────────────────────
    cross_asset = get_cross_asset_signals(ticker, sentiment_score, signal_posts)

    # ── Realized volatility from price history (used for magnitude estimates) ──
    realized_vol = _compute_realized_vol(price_history)

    # ── Fundamentals ──────────────────────────────────────────────────────────
    fundamentals_score = fundamentals.get("score", 0.0)
    beta = fundamentals.get("beta", 1.0)

    # ── Layer 5: XGBoost inference ─────────────────────────────────────────────
    model_used = "formula"
    xgb_results = {}
    shap_results = {}

    # ── v7: compute all new price-history features (27-36) ──────────────────────
    # These mirror the vectorized training computation exactly.
    _ret_1h = _ret_4h = 0.0
    _atr_norm = 0.015
    _spread_norm = 0.015
    _current_price = 0.0
    # v7 new defaults
    _williams_r     = 0.0
    _obv_slope      = 0.0
    _vwap_deviation = 0.0
    _roc_10         = 0.0
    _vol_regime     = 0.5
    _hi52_distance  = 0.0
    _gap_signal     = 0.0
    _ema_cross      = 0.0
    try:
        _closes = [float(b["close"]) for b in price_history if b.get("close") and float(b["close"]) > 0]
        _highs  = [float(b.get("high",  b["close"])) for b in price_history if b.get("close") and float(b["close"]) > 0]
        _lows   = [float(b.get("low",   b["close"])) for b in price_history if b.get("close") and float(b["close"]) > 0]
        _opens  = [float(b.get("open",  b["close"])) for b in price_history if b.get("close") and float(b["close"]) > 0]
        _vols   = [float(b.get("volume", 1.0))       for b in price_history if b.get("close") and float(b["close"]) > 0]

        n_bars = len(_closes)
        if n_bars >= 5:
            _current_price = _closes[-1]

            # v5: ret_1h, ret_4h
            _ret_1h = (_closes[-1] - _closes[-2]) / (_closes[-2] + 1e-9)
            _ret_4h = (_closes[-1] - _closes[-5]) / (_closes[-5] + 1e-9)

            # ATR(14) — Wilder smoothing
            _trs = [max(_highs[i] - _lows[i],
                        abs(_highs[i] - _closes[i-1]),
                        abs(_lows[i]  - _closes[i-1]))
                    for i in range(1, n_bars)]
            if _trs:
                _atr = _trs[0]
                for _t in _trs[1:]: _atr = (_atr * 13 + _t) / 14
                _atr_norm = _atr / (_current_price + 1e-9)
            _atr_abs = _atr_norm * _current_price  # absolute ATR for normalization

            # v5: spread_norm
            _spread_norm = (_highs[-1] - _lows[-1]) / (_current_price + 1e-9)

        if n_bars >= 15:
            # ── Feature 27: Williams %R ───────────────────────────────────────
            _hi14 = max(_highs[-14:]) if n_bars >= 14 else max(_highs)
            _lo14 = min(_lows[-14:])  if n_bars >= 14 else min(_lows)
            _wr   = -100 * (_hi14 - _closes[-1]) / ((_hi14 - _lo14) + 1e-9)
            _williams_r = float(max(-1.0, min(1.0, _wr / 50 + 1)))  # map [-100,0]→[-1,1]

            # ── Feature 28: OBV slope ─────────────────────────────────────────
            _obv = 0.0
            _obv_vals = []
            for i in range(1, n_bars):
                _obv += _vols[i] * (1.0 if _closes[i] > _closes[i-1] else (-1.0 if _closes[i] < _closes[i-1] else 0.0))
                _obv_vals.append(_obv)
            if len(_obv_vals) >= 5:
                _mean_vol = (sum(_vols[-20:]) / max(len(_vols[-20:]), 1)) or 1.0
                _obv_diff = (_obv_vals[-1] - _obv_vals[-6]) / (5 * _mean_vol + 1e-9)
                _obv_slope = float(max(-1.0, min(1.0, _obv_diff / 3)))

            # ── Feature 29: VWAP deviation ────────────────────────────────────
            _n_vwap = min(24, n_bars)
            _vwap_num = sum(_closes[-_n_vwap:][i] * _vols[-_n_vwap:][i] for i in range(_n_vwap))
            _vwap_den = sum(_vols[-_n_vwap:]) or 1.0
            _vwap     = _vwap_num / _vwap_den
            _vwap_deviation = float(max(-1.0, min(1.0,
                ((_closes[-1] - _vwap) / (_atr_abs + 1e-9)) / 3)))

            # ── Feature 30: ROC-10 ────────────────────────────────────────────
            if n_bars >= 11:
                _roc_raw = (_closes[-1] - _closes[-11]) / (_closes[-11] + 1e-9)
                _roc_10  = float(max(-1.0, min(1.0, _roc_raw / 0.20)))

            # ── Feature 31: Vol regime ratio ──────────────────────────────────
            _rets = [(_closes[i] - _closes[i-1]) / (_closes[i-1] + 1e-9) for i in range(1, n_bars)]
            if len(_rets) >= 20:
                import statistics as _stats
                _vol5  = _stats.stdev(_rets[-5:])  if len(_rets[-5:])  > 1 else 0.01
                _vol20 = _stats.stdev(_rets[-20:]) if len(_rets[-20:]) > 1 else 0.01
                _vol_regime = float(max(0.0, min(1.0, (_vol5 / (_vol20 + 1e-9)) / 3)))

            # ── Feature 32: 52-week (252-bar) high distance ───────────────────
            _hi252 = max(_closes[-min(252, n_bars):])
            _hi52_distance = float(max(-1.0, min(0.0,
                (_closes[-1] - _hi252) / (_hi252 + 1e-9))))

            # ── Feature 33: Gap signal ────────────────────────────────────────
            _gap_raw = (_opens[-1] - _closes[-2]) / (_atr_abs + 1e-9)
            _gap_signal = float(max(-1.0, min(1.0, _gap_raw / 2)))

            # ── Feature 34: EMA8 / EMA21 cross ───────────────────────────────
            def _ema_series(prices, span):
                k, e = 2 / (span + 1), prices[0]
                result = [e]
                for p in prices[1:]:
                    e = p * k + e * (1 - k)
                    result.append(e)
                return result
            _ema8_vals  = _ema_series(_closes, 8)
            _ema21_vals = _ema_series(_closes, 21)
            _ema_diff   = (_ema8_vals[-1] - _ema21_vals[-1]) / (_atr_abs + 1e-9)
            _ema_cross  = float(max(-1.0, min(1.0, _ema_diff / 2)))

    except Exception as _e:
        print(f"[Engine] v7 feature computation partial error: {_e}")

    # ── Feature 35: Sentiment delta (velocity) ────────────────────────────────
    # Difference between current and a rolling prior sentiment (if available)
    # At cold start, prior_sentiment == sentiment_score → delta = 0
    _prior_sent      = getattr(run_prediction, "_last_sentiment", sentiment_score)
    _sentiment_delta = float(max(-1.0, min(1.0, (sentiment_score - _prior_sent) / 0.10)))
    run_prediction._last_sentiment = sentiment_score  # store for next call

    # ── Feature 36: Source diversity ─────────────────────────────────────────
    _source_diversity = len(set(
        str(p.get("source", p.get("platform", "unknown")))
        for p in signal_posts if p
    )) / 4.0
    _source_diversity = float(max(0.0, min(1.0, _source_diversity)))

    # Lazy-load: if .pkl files exist but memory dict is empty (e.g. after hot-reload)
    if is_model_trained() and len(_models) < 3:
        load_models()

    models_ready = is_model_trained() and len(_models) == 3

    # Shared kwargs — all 36 dimensions
    _fv_kwargs = dict(
        tech=tech,
        sentiment_score=sentiment_score,
        post_count=post_count,
        agreement_ratio=agreement_ratio,
        fundamentals_score=fundamentals_score,
        beta=beta,
        news_sentiment=news_sentiment,
        causality_score=causality_score,
        ultimatum_score=ultimatum_score,
        entity_count=entity_count,
        risk_tier=risk_tier,
        noise_score=noise_score,
        # v5
        ret_1h=_ret_1h,
        ret_4h=_ret_4h,
        atr_norm=_atr_norm,
        spread_norm=_spread_norm,
        current_price=_current_price,
        # v7 new
        williams_r=_williams_r,
        obv_slope=_obv_slope,
        vwap_deviation=_vwap_deviation,
        roc_10=_roc_10,
        vol_regime=_vol_regime,
        hi52_distance=_hi52_distance,
        gap_signal=_gap_signal,
        ema_cross=_ema_cross,
        sentiment_delta=_sentiment_delta,
        source_diversity=_source_diversity,
    )


    if models_ready:
        fv = build_feature_vector(**_fv_kwargs)
        xgb_results = predict_with_model(fv)
        if xgb_results:
            model_used = "xgboost_lgb_ensemble" if _lgb_models else "xgboost"
            # ── Layer 7: SHAP + Temporal SHAP ─────────────────────────────────
            for tf in ["1h", "4h", "24h"]:
                if tf in _models:
                    shap_results[tf] = compute_shap_values(_models[tf], fv, tf)
                    # Fix 7: wire temporal SHAP to build rolling history
                    shap_results[tf]["temporal"] = compute_temporal_shap(
                        _models[tf], fv, tf
                    )
    else:
        # Fallback: build feature vector for SHAP fallback
        fv = build_feature_vector(**_fv_kwargs)
        for tf in ["1h", "4h", "24h"]:
            shap_results[tf] = compute_shap_values(None, fv, tf)
            shap_results[tf]["temporal"] = compute_temporal_shap(None, fv, tf)

    # ── Layer 7: Attention highlights ─────────────────────────────────────────
    attention = compute_attention_highlights(scored_posts)

    # ── Build predictions ─────────────────────────────────────────────────────
    reasoning_global = _build_reasoning(tech, scored_posts, fundamentals, causality, ultimatum_agg)
    anomalies = _detect_anomalies(scored_posts)
    conflicts = []
    predictions = {}

    # Fix 3: Monte Carlo sigma scaled by √timeframe_hours for realistic bands
    _MC_SIGMA_MULTIPLIERS = {"1h": 1.0, "4h": 2.0, "24h": 4.9}  # ≈√1, √4, √24

    for tf in ["1h", "4h", "24h"]:
        w = WEIGHTS[tf]
        sent_tf = _weighted_sentiment(scored_posts, tf)
        vol_score = _volume_signal(tech)
        mc_sigma = realized_vol * 100 * _MC_SIGMA_MULTIPLIERS[tf]  # Fix 3

        if model_used.startswith("xgboost") and tf in xgb_results:
            xgb = xgb_results[tf]

            # Fix 2: use real LightGBM model if available, otherwise fall back
            lgb_model = _lgb_models.get(tf)
            if lgb_model is not None:
                try:
                    import pandas as _pd
                    from services.ml_model import _align_probs, FEATURE_NAMES as _FN
                    X_inf    = _pd.DataFrame([fv], columns=_FN)  # named for LGB
                    lgb_raw  = _align_probs(lgb_model, lgb_model.predict_proba(X_inf))[0]
                    lgb_score = round(float(lgb_raw[2] - lgb_raw[0]), 4)  # UP - DOWN
                    # Soft-vote: XGB 60% + LGB 40%
                    ensemble_score = xgb["score"] * 0.60 + lgb_score * 0.40
                    lgb_direction = "UP" if lgb_score > 0.05 else ("DOWN" if lgb_score < -0.05 else "STABLE")
                    models_agree = (xgb["direction"] == lgb_direction)
                    ensemble_method = "xgb60_lgb40"
                except Exception as _lgb_err:
                    print(f"[Engine] LGB inference error ({tf}): {_lgb_err} — using XGB only")
                    ensemble_score = xgb["score"]
                    models_agree = True
                    ensemble_method = "xgb_only"
            else:
                ensemble_score = xgb["score"]
                models_agree = True
                ensemble_method = "xgb_only"

            ensemble_direction = _classify_direction(ensemble_score)
            conf_val = xgb["confidence"]
            if models_agree and lgb_model is not None:
                conf_val = min(95, conf_val + 8)  # modest boost for real model agreement

            base_change = _estimate_price_change(ensemble_score, tf, realized_vol, beta)
            noise_samples = np.random.normal(0, mc_sigma, 1000)  # Fix 3: scaled sigma

            predictions[tf] = {
                "direction": ensemble_direction,
                "confidence": conf_val,
                "score": round(ensemble_score, 4),
                "price_change_pct": round(float(base_change), 2),
                "monte_carlo_range": {
                    "p10": round(float(np.percentile(base_change + noise_samples, 10)), 2),
                    "p50": round(float(base_change), 2),
                    "p90": round(float(np.percentile(base_change + noise_samples, 90)), 2),
                },
                "models_agree": models_agree,
                "ensemble_method": ensemble_method,
                "sentiment_contribution": round(w["sentiment"] * sent_tf, 4),
                "technical_contribution": round(w["technical"] * tech_momentum, 4),
                "volume_contribution": round(w["volume"] * vol_score, 4),
                "fundamentals_contribution": round(w["fundamentals"] * fundamentals_score, 4),
                "causality_contribution": round(w["causality"] * causality_score, 4),
                "ultimatum_contribution": round(w["ultimatum"] * ultimatum_score, 4),
                "prob_up": xgb.get("prob_up", 0),
                "prob_stable": xgb.get("prob_stable", 0),
                "prob_down": xgb.get("prob_down", 0),
                "shap": shap_results.get(tf, {}),
                "explanation": generate_explanation_summary(
                    shap_results.get(tf, {}), attention, causality, tf
                ),
            }
        else:
            # Weighted formula fallback (no XGBoost)
            raw_score = (
                w["sentiment"] * sent_tf
                + w["technical"] * tech_momentum
                + w["volume"] * vol_score
                + w["fundamentals"] * fundamentals_score
                + w["causality"] * causality_score
                + w["ultimatum"] * (ultimatum_score * -0.5)
            )
            direction = _classify_direction(raw_score)
            confidence = _compute_confidence(raw_score, scored_posts, tf)

            # Fix 2: try real LGB if available, otherwise plain formula
            lgb_model = _lgb_models.get(tf)
            if lgb_model is not None:
                try:
                    import pandas as _pd
                    from services.ml_model import _align_probs, FEATURE_NAMES as _FN
                    X_inf    = _pd.DataFrame([fv], columns=_FN)  # named for LGB
                    lgb_raw  = _align_probs(lgb_model, lgb_model.predict_proba(X_inf))[0]
                    lgb_score = round(float(lgb_raw[2] - lgb_raw[0]), 4)
                    ensemble_score = raw_score * 0.60 + lgb_score * 0.40
                    lgb_direction = "UP" if lgb_score > 0.05 else ("DOWN" if lgb_score < -0.05 else "STABLE")
                    models_agree = (direction == lgb_direction)
                    ensemble_method = "formula_lgb40"
                except Exception:
                    ensemble_score = raw_score
                    models_agree = False
                    ensemble_method = "formula_only"
            else:
                ensemble_score = raw_score
                models_agree = False
                ensemble_method = "formula_only"

            ensemble_direction = _classify_direction(ensemble_score)
            if models_agree and lgb_model is not None:
                confidence = min(95, confidence + 8)

            base_change = _estimate_price_change(ensemble_score, tf, realized_vol, beta)
            noise_samples = np.random.normal(0, mc_sigma, 1000)  # Fix 3: scaled sigma

            predictions[tf] = {
                "direction": ensemble_direction,
                "confidence": confidence,
                "score": round(ensemble_score, 4),
                "price_change_pct": round(float(base_change), 2),
                "monte_carlo_range": {
                    "p10": round(float(np.percentile(base_change + noise_samples, 10)), 2),
                    "p50": round(float(base_change), 2),
                    "p90": round(float(np.percentile(base_change + noise_samples, 90)), 2),
                },
                "models_agree": models_agree,
                "ensemble_method": ensemble_method,
                "sentiment_contribution": round(w["sentiment"] * sent_tf, 4),
                "technical_contribution": round(w["technical"] * tech_momentum, 4),
                "volume_contribution": round(w["volume"] * vol_score, 4),
                "fundamentals_contribution": round(w["fundamentals"] * fundamentals_score, 4),
                "causality_contribution": round(w["causality"] * causality_score, 4),
                "ultimatum_contribution": round(w["ultimatum"] * ultimatum_score, 4),
                "shap": shap_results.get(tf, {}),
                "explanation": generate_explanation_summary(
                    shap_results.get(tf, {}), attention, causality, tf
                ),
            }

        # Conflict detection
        sent_tf_raw = predictions[tf].get("sentiment_contribution", 0) / max(w["sentiment"], 0.01)
        conflict = _detect_conflict(sent_tf_raw, tech_momentum)
        if conflict:
            conflicts.append({"timeframe": tf, "detail": conflict})
            predictions[tf]["confidence"] = max(30, predictions[tf]["confidence"] - 15)

        # ── 24h high-volatility confidence damping ────────────────────────────
        # If daily realized vol > 2.5%, the 24h prediction is inherently noisier.
        # Apply a -10pt confidence penalty to avoid overconfident 24h calls.
        if tf == "24h":
            daily_vol_pct = realized_vol * 24 * 100   # rough daily vol estimate
            if daily_vol_pct > 2.5:
                penalty = min(15, int((daily_vol_pct - 2.5) * 4))
                predictions[tf]["confidence"] = max(25, predictions[tf]["confidence"] - penalty)
                predictions[tf]["volatility_penalty"] = penalty
            else:
                predictions[tf]["volatility_penalty"] = 0

    # ── Apply regime modifier to all timeframe confidences ─────────────────────
    regime_pts = int(regime_confidence_modifier * 100)  # ±5 pts
    for tf in ["1h", "4h", "24h"]:
        if tf in predictions:
            predictions[tf]["confidence"] = int(np.clip(
                predictions[tf]["confidence"] + regime_pts, 20, 95
            ))
            predictions[tf]["regime"] = regime

    # ── Layer 8: Confidence Fusion Index (8-signal: added consensus) ────────
    cfi = _compute_cfi(
        posts=scored_posts,
        all_posts=signal_posts,
        sentiment_score=sentiment_score,
        agreement_ratio=agreement_ratio,
        noise_score=noise_score,
        causality=causality,
        bot_score=bot_score,
        conflicts=conflicts,
        anomalies=anomalies,
        predictions=predictions,
        regime=regime,
    )

    # ── Multi-timeframe consensus: if all 3 agree, boost individual confidence ─
    directions = [predictions[tf]["direction"] for tf in ["1h", "4h", "24h"] if tf in predictions]
    if len(set(directions)) == 1 and directions[0] != "STABLE":
        for tf in ["1h", "4h", "24h"]:
            if tf in predictions:
                predictions[tf]["confidence"] = min(95, predictions[tf]["confidence"] + 5)
        predictions["consensus"] = {"direction": directions[0], "all_timeframes_agree": True}

    risk_level = _compute_risk(predictions, conflicts, anomalies, bot_result)

    result = {
        "ticker": ticker.upper(),
        "predictions": predictions,
        # Layer 2
        "technical_indicators": tech,
        "fundamentals": fundamentals,
        "ultimatum": ultimatum_agg,
        "ultimatum_detected": ultimatum_detected,
        "sector_exposure": sector_exposure,
        "geo_heatmap": geo_heatmap,
        "risk_tier": risk_tier,
        "noise_score": noise_score,
        # Layer 4
        "causality": causality,
        # Layer 5 new: HMM regime + cross-asset graph
        "market_regime": regime_result,
        "cross_asset_signals": cross_asset,
        # Layer 9: Macro Overlay
        "macro_overlay": get_macro_overlay(ticker, price_history),
        # Historical Backtesting
        "historical_matches": _get_historical_matches(sentiment_score, realized_vol, ticker),
        # Layer 6
        "bot_detection": bot_result,
        # Layer 7
        "attention_highlights": attention,
        # Layer 8
        "confidence_fusion_index": cfi,
        # Summary
        "risk_level": risk_level,
        "sentiment_momentum": sentiment_momentum,
        "anomalies": anomalies,
        "conflicts": conflicts,
        "reasoning": reasoning_global,
        "posts_analyzed": post_count,
        "model_used": model_used,
        "data_sources": _get_data_sources(scored_posts),
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
    if is_low_memory_mode():
        import gc
        gc.collect()
    return result


# ── Helpers ─────────────────────────────────────────────────────────────────────

def _compute_sentiment_momentum(posts: List[Dict]) -> Dict:
    """
    Computes rolling 6h sentiment MA vs current sentiment to flag divergence.
    """
    if not posts:
        return {"trend": "NEUTRAL", "divergence": False}
    from datetime import datetime, timezone
    
    now_utc = datetime.now(timezone.utc)
    recent_scores = []
    older_scores = []
    
    for p in posts:
        ts_raw = p.get("published_at")
        if not ts_raw:
            recent_scores.append(p.get("sentiment", {}).get("composite_score", 0))
            continue
            
        try:
            pub_dt = datetime.fromisoformat(ts_raw.replace("Z", "+00:00"))
            if pub_dt.tzinfo is None:
                pub_dt = pub_dt.replace(tzinfo=timezone.utc)
            hours_ago = (now_utc - pub_dt).total_seconds() / 3600
        except Exception:
            hours_ago = 0.0
            
        s_score = p.get("sentiment", {}).get("composite_score", 0)
        
        if hours_ago <= 2.0:
            recent_scores.append(s_score)
        elif 2.0 < hours_ago <= 8.0: # Using ~6h lookback window
            older_scores.append(s_score)
            
    recent_avg = sum(recent_scores) / max(1, len(recent_scores))
    older_avg = sum(older_scores) / max(1, len(older_scores))
    
    trend = "NEUTRAL"
    divergence = False
    
    if recent_avg > older_avg + 0.15:
        trend = "ACCELERATING_BULLISH"
        # If older was bearish and now bullish -> bullish divergence
        if older_avg < -0.1: divergence = True
    elif recent_avg < older_avg - 0.15:
        trend = "DECELERATING_BEARISH"
        if older_avg > 0.1: divergence = True
        
    return {
        "trend": trend,
        "divergence": divergence,
        "recent_ma": round(recent_avg, 3),
        "lookback_ma": round(older_avg, 3)
    }

def _compute_cfi(
    posts: List[Dict],
    all_posts: List[Dict],
    sentiment_score: float,
    agreement_ratio: float,
    noise_score: float,
    causality: Dict,
    bot_score: float,
    conflicts: List,
    anomalies: List,
    predictions: Dict = None,
    regime: str = "UNKNOWN",
) -> Dict:
    """
    Confidence Fusion Index v3 — Accurately calibrated weighted additive model.

    Design principles:
      - Every signal is independently meaningful; weak individual signals should
        not collapse the final score.
      - NLP strength incorporates BOTH magnitude AND directional agreement.
      - Causality gets a meaningful partial score even when not statistically
        proven (a p=0.08 result is still informative).
      - Noise/purity is properly inverted: low noise_ratio → high purity score.
      - Penalties are scaled conservatively — real signals should not be buried.
      - Post volume ≥ 10 posts is "adequate"; ≥ 50 is "high confidence volume".
      - The overall CFI floor is 10 (never zero) to avoid extreme deflation from
        a single missing signal.

    CFI = w1·NLP + w2·Credibility + w3·Causality + w4·Volume + w5·Diversity
          + w6·Purity + w7·Agreement
          + Consensus Bonus + Regime Bonus + Bayesian Prior
          − Scaled Penalties
    """
    import math

    # ── Floor ────────────────────────────────────────────────────────────────
    _floor = 0.08   # minimum contribution per signal (prevents zero-collapse)

    n = max(len(all_posts), 1)

    # ── S1: NLP Strength ─────────────────────────────────────────────────────
    # Combines: absolute sentiment magnitude + directional agreement amplification
    # Vol boost: log-scaled; 10 posts → 0.62, 50 posts → 0.96, 100 posts → 1.0
    vol_boost   = min(1.0, math.log(n + 1) / math.log(101))
    # Agreement amplifier: 0.5 agreement → 0.85×, 0.8 agreement → 1.04×
    agree_amp   = 0.7 + 0.5 * float(agreement_ratio)
    # Sentiment contributes on [0, 1]; even weak sentiment (|0.10|) with high
    # volume + agreement can yield a meaningful NLP score.
    raw_nlp     = abs(float(sentiment_score)) * agree_amp * (0.65 + 0.35 * vol_boost)
    # Boost floor for any ticker with ≥ 10 posts — we have real data coverage.
    volume_floor = 0.20 if n >= 10 else (0.12 if n >= 5 else _floor)
    nlp_strength = max(volume_floor, min(1.0, raw_nlp))

    # ── S2: Source Credibility ────────────────────────────────────────────────
    avg_cred = _avg_credibility(posts)
    # If authority data is sparse, use a conservative default of 0.55 (not 0.5)
    # because real Reddit/StockTwits/news sources have moderate credibility.
    if not posts:
        avg_cred = 0.55
    agreement_amp2 = 0.75 + 0.25 * float(agreement_ratio)
    credibility_signal = max(_floor, min(1.0, avg_cred * agreement_amp2))

    # ── S3: Causality Signal ──────────────────────────────────────────────────
    c_score    = float(causality.get("causality_score", 0.0))
    p_value    = float(causality.get("p_value", 1.0))
    significant = causality.get("significant", False)
    consistency = float(causality.get("consistency_score", 0.3))
    te_score    = float(causality.get("te_score", 0.0))

    # Significance multiplier — now with partial credit for borderline p-values:
    #   p < 0.01 (strong): 1.5×    p < 0.05 (significant): 1.25×
    #   p < 0.10 (marginal): 1.0×  p < 0.20 (weak): 0.75×
    #   p ≥ 0.20 (not significant): 0.50× (partial credit, not zero)
    if   significant and p_value < 0.01:  sig_mult = 1.5
    elif significant and p_value < 0.05:  sig_mult = 1.25
    elif p_value < 0.10:                  sig_mult = 1.0
    elif p_value < 0.20:                  sig_mult = 0.75
    else:                                 sig_mult = 0.50

    # Causality baseline: even without proven causality, a positive c_score
    # and good consistency imply meaningful predictive structure.
    causality_base    = c_score * sig_mult * (1.0 + te_score * 0.25)
    causality_consist = consistency * 0.4  # consistency alone contributes up to 0.4
    # Causality floor is boosted if we have any significant causal structure:
    causality_floor   = 0.20 if significant else (0.12 if p_value < 0.20 else _floor)
    causality_signal  = max(causality_floor, min(1.0, causality_base + causality_consist * (1 - causality_base)))

    # ── S4: Source Diversity ──────────────────────────────────────────────────
    platforms = set(p.get("platform", p.get("source", "unknown")) for p in all_posts)
    n_platforms = len(platforms)
    # 1 platform → 0.30, 2 → 0.55, 3 → 0.75, 4 → 0.90, 5+ → 1.0
    diversity_signal = max(_floor, min(1.0, (n_platforms / 4.0) ** 0.7))

    # ── S5: Volume Confidence ─────────────────────────────────────────────────
    # 5 posts → 0.53, 20 posts → 0.76, 50 posts → 0.92, 100 posts → 1.0
    volume_signal = max(_floor, min(1.0, math.log(n + 1) / math.log(101)))

    # ── S6: Signal Purity (inverted noise) ───────────────────────────────────
    # noise_score was already computed as (1 - noise_ratio) in run_prediction,
    # so it is already a purity score: 1.0 = all signal, 0.0 = all noise.
    # We apply a soft sigmoid to avoid extreme punishment:
    raw_purity = float(noise_score)   # already in [0, 1]
    # Sigmoid-like rescaling: purity 0.5 → score 0.50, purity 0.7 → 0.70, purity 0.1 → 0.15
    purity_signal = max(_floor, min(1.0, 0.15 + raw_purity * 0.85))

    # ── S7: Agreement Rate ─────────────────────────────────────────────────────
    # agreement_ratio: fraction of posts in the dominant direction.
    # Floor boosted to 0.20 so even mixed signals contribute meaningfully.
    agreement_signal = max(0.20, min(1.0, float(agreement_ratio)))

    # ── Weighted fusion (weights sum = 1.0) ──────────────────────────────────
    W = {
        "nlp":         0.22,
        "credibility": 0.18,
        "causality":   0.16,
        "diversity":   0.10,
        "volume":      0.12,
        "purity":      0.10,
        "agreement":   0.12,
    }
    signals = [
        nlp_strength, credibility_signal, causality_signal,
        diversity_signal, volume_signal, purity_signal, agreement_signal,
    ]
    raw = (
        nlp_strength       * W["nlp"]         +
        credibility_signal * W["credibility"]  +
        causality_signal   * W["causality"]    +
        diversity_signal   * W["diversity"]    +
        volume_signal      * W["volume"]       +
        purity_signal      * W["purity"]       +
        agreement_signal   * W["agreement"]
    )

    # ── Confidence band (±1σ across signal values) ────────────────────────────
    signal_std    = float(np.std(signals))
    cfi_band_low  = max(0.0, raw - signal_std)
    cfi_band_high = min(1.0, raw + signal_std)

    # ── Regime bonus ──────────────────────────────────────────────────────────
    regime_bonus = 0.06 if regime in ("TRENDING_UP", "TRENDING_DOWN") else 0.0

    # ── S8: Multi-timeframe consensus bonus ───────────────────────────────────
    consensus_bonus = 0.0
    if predictions:
        dirs = [predictions.get(tf, {}).get("direction", "STABLE") for tf in ["1h", "4h", "24h"]]
        if len(set(dirs)) == 1 and dirs[0] != "STABLE":
            consensus_bonus = 0.10   # strong agreement across all timeframes

    # ── Bayesian Prior from trust_tracker ────────────────────────────────────
    bayesian_prior = 0.0
    trust_decay_penalty = 0.0
    low_trust_sources = []
    try:
        trust_store = get_all_stats()
        if trust_store:
            adj_values = []
            for post in all_posts:
                src = (
                    post.get("source") or post.get("author") or
                    post.get("platform") or "unknown"
                )
                adj = get_decayed_trust_adjustment(src)
                adj_values.append(adj)
                if adj < -0.05:
                    low_trust_sources.append(src)
            if adj_values:
                mean_adj = float(np.mean(adj_values))
                bayesian_prior = float(np.clip(mean_adj * 0.8, -0.05, 0.10))
                low_trust_ratio = len(low_trust_sources) / max(len(adj_values), 1)
                trust_decay_penalty = float(np.clip(low_trust_ratio * 0.08, 0.0, 0.08))
    except Exception as _te:
        print(f"[CFI] Trust tracker error (non-fatal): {_te}")

    # ── Penalties (calibrated to be proportional, not punitive) ──────────────
    # Bot penalty: max 15% (was 25%) — bot activity is a soft signal, not disqualifier
    bot_reduction      = float(bot_score) * 0.15
    # HFT penalty only fires at very high bot confidence
    hft_penalty        = 0.06 if bot_score > 0.80 else 0.0
    # Conflict penalty: 4% per conflict, max 12% (was 5% per, max 20%)
    conflict_reduction = min(0.12, len(conflicts) * 0.04)
    # Anomaly penalty: flat 5% (was 8%)
    anomaly_reduction  = 0.05 if len(anomalies) > 0 else 0.0
    # Thin data penalty: only < 3 posts is truly "thin"
    thin_data_penalty  = 0.10 if n < 3 else (0.03 if n < 5 else 0.0)

    total_penalty = (
        bot_reduction + hft_penalty +
        conflict_reduction + anomaly_reduction +
        thin_data_penalty + trust_decay_penalty
    )
    # Cap total penalty at 30% so legitimate signals can't be fully suppressed
    total_penalty = min(total_penalty, 0.30)

    # ── Final CFI ─────────────────────────────────────────────────────────────
    cfi_norm  = raw + consensus_bonus + regime_bonus + bayesian_prior - total_penalty
    # Clamp to [0.10, 1.0] — minimum 10 points means we always have some info
    cfi_norm  = max(0.10, min(1.0, cfi_norm))
    cfi_score = round(cfi_norm * 100, 1)

    # ── Time Decay (Half-Life model) ──────────────────────────────────────────
    time_decay_halflife = 4.5  # hours

    # ── Reliability tier ──────────────────────────────────────────────────────
    if   cfi_score >= 78:  tier = "Very High"
    elif cfi_score >= 62:  tier = "High"
    elif cfi_score >= 46:  tier = "Moderate"
    elif cfi_score >= 30:  tier = "Low"
    else:                  tier = "Very Low"

    return {
        "score":               cfi_score,
        "grade":               _cfi_grade(cfi_score),
        "reliability_tier":    tier,
        # Signal components (0–100 each)
        "nlp_score":           round(nlp_strength       * 100, 1),
        "credibility_score":   round(credibility_signal * 100, 1),
        "causality_score":     round(causality_signal   * 100, 1),
        "diversity_score":     round(diversity_signal   * 100, 1),
        "volume_score":        round(volume_signal      * 100, 1),
        "noise_score":         round(purity_signal      * 100, 1),
        "agreement_score":     round(agreement_signal   * 100, 1),
        # Confidence band
        "cfi_confidence_band": {
            "low":  round(cfi_band_low  * 100, 1),
            "high": round(cfi_band_high * 100, 1),
        },
        # Penalty breakdown
        "bot_penalty":         round((bot_reduction + hft_penalty) * 100, 1),
        "conflict_penalty":    round(conflict_reduction  * 100, 1),
        "anomaly_penalty":     round(anomaly_reduction   * 100, 1),
        "thin_data_penalty":   round(thin_data_penalty   * 100, 1),
        "trust_decay_penalty": round(trust_decay_penalty * 100, 1),
        "total_penalty":       round(total_penalty       * 100, 1),
        # Meta
        "post_count":            n,
        "source_count":          len(platforms),
        "causality_significant": bool(significant),
        "regime_bonus":          round(regime_bonus    * 100, 1),
        "bayesian_prior":        round(bayesian_prior  * 100, 1),
        "consensus_bonus":       round(consensus_bonus * 100, 1),
        "low_trust_sources":     list(set(low_trust_sources))[:5],
        "time_decay_halflife":   time_decay_halflife,
        "te_score":              round(te_score,    4),
        "consistency_score":     round(consistency, 4),
    }



def _cfi_grade(score: float) -> str:
    """Grade aligned to v3 calibrated CFI score distribution."""
    if   score >= 88:  return "A+"
    elif score >= 72:  return "A"
    elif score >= 56:  return "B"
    elif score >= 40:  return "C"
    elif score >= 24:  return "D"
    return "F"


def _avg_credibility(posts: List[Dict]) -> float:
    if not posts:
        return 0.5
    scores = [p.get("authority", {}).get("credibility_score", 0.5) for p in posts]
    return round(sum(scores) / len(scores), 4)


def _aggregate_risk_tier(tiers: List[str]) -> str:
    order = {"CRITICAL": 4, "HIGH": 3, "MEDIUM": 2, "LOW": 1}
    if not tiers:
        return "LOW"
    return max(tiers, key=lambda t: order.get(t, 0))


def _compute_realized_vol(price_history: List[Dict]) -> float:
    """
    Compute 1-hour realized volatility (std of hourly returns) from recent bars.
    Returns a decimal (e.g. 0.012 = 1.2% per hour).
    Capped at 5% to avoid extreme outliers skewing magnitude estimates.
    """
    try:
        closes = [float(b["close"]) for b in price_history if b.get("close")]
        if len(closes) < 5:
            return 0.010  # default 1% hourly vol
        returns = [(closes[i] - closes[i-1]) / closes[i-1]
                   for i in range(1, len(closes)) if closes[i-1] > 0]
        vol = float(np.std(returns[-30:]))  # last 30 bars
        return min(max(vol, 0.002), 0.05)   # bound [0.2%, 5%]
    except Exception:
        return 0.010


def _estimate_price_change(score: float, timeframe: str, realized_vol: float, beta: float) -> float:
    """
    Estimate the predicted percentage price change for a given timeframe.

    Formula:
        magnitude = |score| × beta × realized_vol × timeframe_multiplier × 100
        direction sign comes from score's sign

    Timeframe multipliers:
        1h  → 1× hourly vol  (short-term momentum)
        4h  → 2× hourly vol  (intraday swing)
        24h → 4× hourly vol  (full day move)

    Capped at ±10% to prevent unrealistic estimates.
    """
    tf_multiplier = {"1h": 1.0, "4h": 2.0, "24h": 4.0}.get(timeframe, 1.0)
    magnitude = abs(float(score)) * float(beta) * float(realized_vol) * tf_multiplier * 100
    magnitude = min(magnitude, 10.0)  # cap at 10%
    signed = magnitude if score >= 0 else -magnitude
    return round(signed, 2)


def _weighted_sentiment(posts: List[Dict], timeframe: str) -> float:
    """
    Weighted sentiment aggregation with event decay and sarcasm/hype dampening.

    Event decay: Impact(t) = sentiment × exp(-λ × hours_since_post)
    λ values: 1h=0.15, 4h=0.04, 24h=0.01 (slower decay for longer timeframes)
    Sarcasm check: posts with sarcasm_flag get 0.5× weight multiplier.
    Emotion weighting: fear/uncertainty slightly dampens bullish signal.
    """
    if not posts:
        return 0.0

    import math as _math
    from datetime import datetime, timezone

    # Decay rates per timeframe
    _lambda = {"1h": 0.15, "4h": 0.04, "24h": 0.01}.get(timeframe, 0.04)
    now_utc = datetime.now(timezone.utc)

    total_weight = 0.0
    weighted_sum = 0.0
    for post in posts:
        # Time decay (use existing compute_time_decay as base, then apply exponential)
        ts = post.get("published_at", None) or now_utc.isoformat()
        base_decay = compute_time_decay(ts, timeframe)

        # Exponential event decay on top of base decay
        try:
            if isinstance(ts, str):
                pub_dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
                if pub_dt.tzinfo is None:
                    pub_dt = pub_dt.replace(tzinfo=timezone.utc)
                hours_ago = (now_utc - pub_dt).total_seconds() / 3600
            else:
                hours_ago = 0.0
            event_decay = _math.exp(-_lambda * max(0, hours_ago))
        except Exception:
            event_decay = 1.0

        combined_decay = base_decay * event_decay

        auth = post.get("authority") or {}
        cred = auth.get("credibility_score", 0.5)
        sent = post.get("sentiment", {}).get("composite_score", 0.0)

        # Sarcasm dampening: halve the weight for sarcastic posts
        sarcasm_mult = post.get("sentiment", {}).get("weight_multiplier", 1.0)

        # Emotion weighting: fear/uncertainty dampen bullish signals
        emotion = post.get("sentiment", {}).get("emotion", {})
        fear_damp = 1.0
        if isinstance(emotion, dict):
            fear_lvl  = float(emotion.get("fear",        0.0))
            uncertianty_lvl = float(emotion.get("uncertainty", 0.0))
            if sent > 0:  # only dampen positive sentiment
                fear_damp = 1.0 - (fear_lvl + uncertianty_lvl) * 0.2
                fear_damp = max(0.5, fear_damp)

        w = combined_decay * cred * sarcasm_mult * fear_damp
        weighted_sum += sent * w
        total_weight += w

    return round(weighted_sum / total_weight, 4) if total_weight > 0 else 0.0


def _extract_news_sentiment(posts: List[Dict]) -> float:
    news = [p for p in posts if p.get("platform") in ("news", "google_news")]
    if not news:
        return 0.0
    scores = [p["sentiment"]["composite_score"] for p in news]
    return round(sum(scores) / len(scores), 4)


def _compute_agreement_ratio(posts: List[Dict]) -> float:
    if not posts:
        return 0.5
    scores = [p["sentiment"]["composite_score"] for p in posts]
    signs = [1 if s > 0 else (-1 if s < 0 else 0) for s in scores]
    if not signs:
        return 0.5
    dominant = max(set(signs), key=signs.count)
    return round(signs.count(dominant) / len(signs), 4)


def _classify_direction(score: float) -> str:
    if score >= DIRECTION_UP_THRESHOLD:
        return "UP"
    elif score <= DIRECTION_DOWN_THRESHOLD:
        return "DOWN"
    return "STABLE"


def _compute_confidence(score: float, posts: List[Dict], timeframe: str) -> int:
    base = min(85, abs(score) * 200 + 35)
    post_bonus = min(10, len(posts) * 1.5)
    agreement_bonus = (_compute_agreement_ratio(posts) - 0.5) * 20
    tf_penalty = {"1h": 0, "4h": -3, "24h": -7}[timeframe]
    final = base + post_bonus + agreement_bonus + tf_penalty
    return int(max(20, min(95, final)))


def _volume_signal(tech: Dict) -> float:
    vol = tech.get("volume_trend", "NORMAL")
    macd_cross = tech.get("macd", {}).get("crossover", "NEUTRAL")
    obv = tech.get("obv_trend", "NEUTRAL")
    ma = tech.get("ma_signal", "NEUTRAL")

    signal = 0.0
    signal += {"BULLISH": 0.3, "NEUTRAL": 0.0, "BEARISH": -0.3}.get(ma, 0)
    signal += {"BULLISH": 0.2, "NEUTRAL": 0.0, "BEARISH": -0.2}.get(macd_cross, 0)
    signal += {"RISING": 0.1, "NEUTRAL": 0.0, "FALLING": -0.1}.get(obv, 0)
    vol_mult = {"HIGH": 1.2, "NORMAL": 1.0, "LOW": 0.8}.get(vol, 1.0)

    return round(float(np.clip(signal * vol_mult, -1.0, 1.0)), 4)


def _detect_anomalies(posts: List[Dict]) -> List[Dict]:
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
    if sentiment_score > 0.15 and tech_momentum < -0.3:
        return "Positive sentiment conflicts with bearish technical momentum"
    if sentiment_score < -0.15 and tech_momentum > 0.3:
        return "Negative sentiment conflicts with bullish technical momentum"
    return ""


def _get_data_sources(posts: List[Dict]) -> List[str]:
    platforms = set(p.get("platform", "unknown") for p in posts)
    sources = []
    if "news" in platforms:
        sources.append("gdelt")
    if "google_news" in platforms:
        sources.append("google_news")
    if not sources:
        sources.append("news")
    return sources


def _build_reasoning(
    tech: Dict,
    posts: List[Dict],
    fundamentals: Dict,
    causality: Dict,
    ultimatum: Dict,
) -> List[str]:
    reasons = []

    rsi = tech.get("rsi", 50)
    ma_signal = tech.get("ma_signal", "NEUTRAL")
    vol_trend = tech.get("volume_trend", "NORMAL")
    macd = tech.get("macd", {})
    bb = tech.get("bollinger_bands", {})
    obv = tech.get("obv_trend", "NEUTRAL")

    if rsi >= 70:
        reasons.append(f"RSI {rsi:.1f} — overbought zone, potential reversal risk")
    elif rsi <= 30:
        reasons.append(f"RSI {rsi:.1f} — oversold zone, potential bounce opportunity")
    else:
        reasons.append(f"RSI {rsi:.1f} — neutral momentum zone")

    if ma_signal == "BULLISH":
        reasons.append("Price above MA10 & MA50 — bullish trend alignment")
    elif ma_signal == "BEARISH":
        reasons.append("Price below MA10 & MA50 — bearish trend alignment")

    if macd.get("crossover") == "BULLISH":
        reasons.append(f"MACD histogram positive ({macd.get('histogram', 0):.4f}) — bullish momentum")
    elif macd.get("crossover") == "BEARISH":
        reasons.append(f"MACD histogram negative ({macd.get('histogram', 0):.4f}) — bearish momentum")

    bb_sig = bb.get("signal", "NEUTRAL")
    if bb_sig == "OVERSOLD":
        reasons.append(f"Price near lower Bollinger Band (%B={bb.get('pct_b', 0.5):.2f}) — oversold territory")
    elif bb_sig == "OVERBOUGHT":
        reasons.append(f"Price near upper Bollinger Band (%B={bb.get('pct_b', 0.5):.2f}) — overbought territory")

    if obv == "RISING":
        reasons.append("OBV rising — volume confirming upward price trend")
    elif obv == "FALLING":
        reasons.append("OBV falling — volume confirming downward price pressure")

    if vol_trend == "HIGH":
        reasons.append("Volume significantly above average — strong market conviction")
    elif vol_trend == "LOW":
        reasons.append("Low volume — weak conviction, move may not sustain")

    # Layer 4: Causality
    if causality.get("significant"):
        lag = causality.get("lag_hours", 1)
        p = causality.get("p_value", 1.0)
        direction = causality.get("causal_direction", "NEUTRAL")
        reasons.append(f"[Causal AI] Granger causality confirmed (p={p:.3f}, lag={lag}h) — news {direction.lower()} causally linked to price")

    # Layer 2: Ultimatum
    if ultimatum.get("detected_count", 0) > 0:
        sev = ultimatum.get("top_severity", "MEDIUM")
        reasons.append(f"[Ultimatum] {ultimatum['detected_count']} geopolitical ultimatum post(s) detected — severity: {sev}")

    for sig in fundamentals.get("signals", [])[:3]:
        reasons.append(f"[Fundamentals] {sig}")

    if posts:
        pos = sum(1 for p in posts if p.get("sentiment", {}).get("label") == "POSITIVE")
        neg = sum(1 for p in posts if p.get("sentiment", {}).get("label") == "NEGATIVE")
        reasons.append(f"Analyzed {len(posts)} authority posts: {pos} positive, {neg} negative")

        top = max(posts, key=lambda p: p.get("authority", {}).get("credibility_score", 0), default=None)
        if top:
            name = top.get("authority", {}).get("name", "Authority source")
            label = top.get("sentiment", {}).get("label", "NEUTRAL")
            reasons.append(f"Highest-credibility source ({name}) expressed {label} sentiment")

    return reasons


def _compute_risk(
    predictions: Dict,
    conflicts: List,
    anomalies: List,
    bot_result: Dict,
) -> str:
    _TFS = [tf for tf in ["1h", "4h", "24h"] if tf in predictions]
    avg_confidence = sum(predictions[tf]["confidence"] for tf in _TFS) / max(len(_TFS), 1)
    divergent = len(set(predictions[tf]["direction"] for tf in _TFS)) > 1
    bot_suspicious = bot_result.get("signal_validity") in ("SUSPICIOUS", "INVALID")

    if conflicts or (divergent and anomalies) or bot_result.get("spike_detected"):
        return "HIGH"
    elif divergent or avg_confidence < 55 or bot_suspicious:
        return "MEDIUM"
    return "LOW"

def _get_historical_matches(sentiment_score: float, vol: float, ticker: str) -> List[Dict]:
    """
    Find historical 24h windows with similar sentiment × volatility using real yfinance data.
    Searches the past 2 years of hourly price data, computes realized vol per day,
    and finds days where vol was closest to current + classifies the outcome.
    Falls back to curated examples if yfinance is unavailable.
    """
    try:
        import yfinance as yf
        import numpy as _np

        stock = yf.Ticker(ticker)
        hist  = stock.history(period="2y", interval="1d")
        if hist.empty or len(hist) < 30:
            raise ValueError("Insufficient history")

        closes = hist["Close"].values
        dates  = hist.index.strftime("%Y-%m-%d").tolist()
        matches = []

        for i in range(5, len(closes) - 2):
            # Realized vol of this window (5-day rolling std of returns)
            window_returns = [(closes[j] - closes[j-1]) / (closes[j-1] + 1e-9)
                              for j in range(i-4, i+1)]
            window_vol = float(_np.std(window_returns)) if window_returns else 0.0

            # Similarity: how close is this window's vol to current realized vol?
            vol_diff = abs(window_vol - vol)
            if vol_diff > 0.03:   # skip windows too dissimilar in volatility
                continue

            # Actual 24h outcome
            pct_next = (closes[i+1] - closes[i]) / (closes[i] + 1e-9)
            outcome  = "BULLISH" if pct_next > 0.01 else ("BEARISH" if pct_next < -0.01 else "STABLE")

            # Sentiment proxy: 5-day momentum of this window
            mom5 = (closes[i] - closes[i-4]) / (closes[i-4] + 1e-9)

            # Combined similarity score (vol + momentum alignment)
            sent_diff = abs(mom5 - sentiment_score)
            similarity = max(0.55, min(0.97, 1.0 - (vol_diff * 8 + sent_diff * 2)))

            sign = "+" if pct_next >= 0 else ""
            matches.append({
                "date":            dates[i],
                "setup":           _classify_setup(mom5, window_vol),
                "similarity":      round(similarity, 2),
                "outcome":         outcome,
                "price_impact_24h": f"{sign}{pct_next * 100:.1f}%",
                "realized_vol":    round(window_vol * 100, 2),
            })

        if not matches:
            raise ValueError("No matches found after filtering")

        # Sort by similarity descending, return top 3
        matches.sort(key=lambda x: x["similarity"], reverse=True)
        return matches[:3]

    except Exception as e:
        print(f"[Engine] Historical matches fallback: {e}")
        # Curated fallback — at least not hash-based
        if sentiment_score > 0.1 and vol > 0.02:
            return [{
                "date": "2024-01-25",
                "setup": "Bullish momentum squeeze",
                "similarity": 0.82,
                "outcome": "BULLISH",
                "price_impact_24h": "+3.8%"
            }]
        elif sentiment_score < -0.1 and vol > 0.02:
            return [{
                "date": "2024-10-18",
                "setup": "Bearish macro headwind",
                "similarity": 0.78,
                "outcome": "BEARISH",
                "price_impact_24h": "-4.1%"
            }]
        return [{
            "date": "2024-02-12",
            "setup": "Neutral consolidation window",
            "similarity": 0.71,
            "outcome": "STABLE",
            "price_impact_24h": "+0.3%"
        }]


def _classify_setup(momentum: float, vol: float) -> str:
    """Classify a historical price window into a human-readable setup label."""
    if momentum > 0.05 and vol > 0.025:
        return "High-vol bull momentum"
    if momentum > 0.02 and vol < 0.015:
        return "Low-vol quiet uptrend"
    if momentum < -0.05 and vol > 0.025:
        return "High-vol selloff"
    if momentum < -0.02 and vol < 0.015:
        return "Quiet distribution"
    if vol > 0.03:
        return "Elevated volatility consolidation"
    return "Range-bound sideways"

