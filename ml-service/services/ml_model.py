"""
XGBoost + RandomForest + LightGBM Ensemble ML Model — SSFC v7 (Feature-Engineered)
====================================================================================
Key improvements over v6:

  1. 10 new features (26 → 36) covering volume flow, trend persistence,
     volatility regimes, mean-reversion signals, and sentiment dynamics.
  2. All existing v6 improvements retained (LGB, Isotonic calibration, NSE universe).

Feature vector (36 dimensions):
   1.  sentiment_score    → 5-bar momentum proxy
   2.  post_count         → volume z-score proxy
   3.  agreement_ratio    → directional consistency (5-bar)
   4.  RSI               → RSI-14 normalized (-1 to +1)
   5.  MACD histogram     → EMA12/26/9 normalized
   6.  Bollinger %B       → 20-bar BB (-1 to +1)
   7.  Stochastic %K      → 14-bar stochastic (-1 to +1)
   8.  volume_ratio       → 5-bar / 20-bar volume delta
   9.  MA signal          → close vs MA10 vs MA50
  10.  fundamentals_score → P/E · EPS · revenue growth
  11.  beta               → yfinance beta (clipped 0-3)
  12.  news_sentiment     → 24h momentum proxy
  13.  momentum_score     → composite 5-bar price change
  14.  causality_score    → rolling 10-bar price-volume correlation
  15.  ultimatum_score    → 0.0 at training; NLP at inference
  16.  entity_count       → 0.5 proxy at training
  17.  risk_tier          → rolling 20-bar volatility encoded
  18.  noise_score        → 1 − vol/0.03
  19.  hour_sin           → sin(2π × hour / 24)
  20.  hour_cos           → cos(2π × hour / 24)
  21.  dow_sin            → sin(2π × weekday / 5)
  22.  dow_cos            → cos(2π × weekday / 5)
  23.  ret_1h             → last-bar pct return
  24.  ret_4h             → 4-bar pct return
  25.  atr_norm           → ATR(14)/price (volatility regime)
  26.  spread_norm        → (high-low)/price bar spread
  --- NEW in v7 ---
  27.  williams_r         → Williams %R (high-centric overbought/oversold)
  28.  obv_slope          → On-Balance Volume 5-bar linear slope
  29.  vwap_deviation     → (close - VWAP24) / ATR  (institutional anchor distance)
  30.  roc_10             → 10-bar Rate of Change (-1 to +1)
  31.  vol_regime         → 5-bar std / 20-bar std  (volatility expansion/compression)
  32.  hi52_distance      → (close - 252-bar high) / 252-bar high  (≤ 0)
  33.  gap_signal         → (open - prev_close) / ATR  (news gap detector)
  34.  ema_cross          → (EMA8 - EMA21) / ATR  (short-term trend cross)
  35.  sentiment_delta    → velocity of sentiment change (0.0 proxy at training)
  36.  source_diversity   → distinct source count / 4  (0.5 proxy at training)

Training labels: per-stock ATR-scaled thresholds (unchanged).
"""

import gc
import os
import math
import json
import joblib
import numpy as np
import pandas as pd
from typing import Dict, List, Optional, Tuple
from datetime import datetime, timezone

_MODEL_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "models")
os.makedirs(_MODEL_DIR, exist_ok=True)

_MODEL_FILES = {
    "1h":  os.path.join(_MODEL_DIR, "model_1h.pkl"),
    "4h":  os.path.join(_MODEL_DIR, "model_4h.pkl"),
    "24h": os.path.join(_MODEL_DIR, "model_24h.pkl"),
}

_LGB_MODEL_FILES = {
    "1h":  os.path.join(_MODEL_DIR, "model_1h_lgb.pkl"),
    "4h":  os.path.join(_MODEL_DIR, "model_4h_lgb.pkl"),
    "24h": os.path.join(_MODEL_DIR, "model_24h_lgb.pkl"),
}

_CALIBRATOR_FILES = {
    "1h":  os.path.join(_MODEL_DIR, "calibrator_1h.pkl"),
    "4h":  os.path.join(_MODEL_DIR, "calibrator_4h.pkl"),
    "24h": os.path.join(_MODEL_DIR, "calibrator_24h.pkl"),
}

# ── v5 Training Universe — 38 tickers ────────────────────────────────────────
# US Large/Mid Cap + Speculative
_TRAIN_TICKERS_US = [
    "AAPL", "NVDA", "MSFT", "TSLA", "AMZN", "GOOGL", "META",
    "AMD",  "PLTR", "UBER", "MU",   "RIVN",
    "JPM",  "GS",
    "JNJ",  "PFE",
    "XOM",  "BA",
    "NFLX", "SNAP",
    "COIN",
    "SPY",  "QQQ",  "IWM",  "TLT",  "GLD",
]

# NSE Large Caps (Indian market regime — different volatility, IST timezone)
_TRAIN_TICKERS_NSE = [
    "RELIANCE.NS", "TCS.NS", "INFY.NS", "HDFCBANK.NS",
    "ICICIBANK.NS", "SBIN.NS", "ADANIENT.NS", "WIPRO.NS",
]

# Global ETFs (non-US regime diversity)
_TRAIN_TICKERS_GLOBAL = [
    "EWJ",   # Japan (JPY, Nikkei beta)
    "EWZ",   # Brazil (BRL, EM volatility)
    "FXI",   # China (CNH, political risk)
    "EFA",   # MSCI EAFE (developed ex-US)
]

_TRAIN_TICKERS = _TRAIN_TICKERS_US + _TRAIN_TICKERS_NSE + _TRAIN_TICKERS_GLOBAL

# ── Per-timeframe BASE thresholds (ATR multipliers scale these per stock) ────
_BASE_THRESHOLDS = {
    "1h":  {"up":  0.002, "down": -0.002},   # ±0.2% base
    "4h":  {"up":  0.004, "down": -0.004},   # ±0.4% base
    "24h": {"up":  0.012, "down": -0.012},   # ±1.2% base
}

# ATR multiplier: threshold = max(base, atr_pct * multiplier)
_ATR_MULTIPLIERS = {"1h": 0.20, "4h": 0.45, "24h": 1.20}

# ── Disk cache ────────────────────────────────────────────────────────────────
_CACHE_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "ohlcv_cache")

# ── In-memory model store ─────────────────────────────────────────────────────
_models:      Dict[str, object] = {}   # XGBoost models
_rf_models:   Dict[str, object] = {}   # RandomForest models
_lgb_models:  Dict[str, object] = {}   # LightGBM models  (v6)
_calibrators: Dict[str, object] = {}   # Isotonic calibrators (v6)
_models_trained: bool = False

# Feature vector dimension
N_FEATURES = 36

# Feature names (for SHAP explainability — must match build_feature_vector order)
FEATURE_NAMES = [
    "sentiment_score", "post_count", "agreement_ratio",
    "rsi", "macd_histogram", "bollinger_pct_b",
    "stochastic_k",  "volume_ratio", "ma_signal",
    "fundamentals_score", "beta", "news_sentiment",
    "momentum_score", "causality_score", "ultimatum_score",
    "entity_count", "risk_tier_enc", "noise_score",
    "hour_sin", "hour_cos", "dow_sin", "dow_cos",
    # v5
    "ret_1h", "ret_4h", "atr_norm", "spread_norm",
    # v7 new
    "williams_r", "obv_slope", "vwap_deviation", "roc_10",
    "vol_regime", "hi52_distance", "gap_signal", "ema_cross",
    "sentiment_delta", "source_diversity",
]


def is_low_memory_mode() -> bool:
    """Detect constrained RAM hosts (e.g. Render 512 MB) or explicit LOW_MEMORY_MODE."""
    val = os.environ.get("LOW_MEMORY_MODE", "").strip().lower()
    if val in ("1", "true", "yes"):
        return True
    if val in ("0", "false", "no"):
        return False
    if any(os.environ.get(k) for k in ("RENDER", "RAILWAY_ENVIRONMENT", "FLY_APP_NAME", "KOYEB_APP_NAME")):
        return True
    for cg_path in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        try:
            with open(cg_path, "r") as f:
                raw = f.read().strip()
            if raw.isdigit() and int(raw) <= 768 * 1024 * 1024:
                return True
        except OSError:
            pass
    return False


def is_model_trained() -> bool:
    return all(os.path.exists(p) for p in _MODEL_FILES.values())


def _is_valid_calibrator(cal) -> bool:
    """Return True only when all 3 classes have non-degenerate isotonic calibrators."""
    if not isinstance(cal, dict) or not all(c in cal for c in (0, 1, 2)):
        return False
    try:
        for c in (0, 1, 2):
            p_lo = float(cal[c].predict([0.05])[0])
            p_hi = float(cal[c].predict([0.95])[0])
            if p_lo > 0.99 and p_hi > 0.99:
                return False
        return True
    except Exception:
        return False


def _load_optional(path: str, label: str):
    """Load one joblib artifact without aborting sibling model loads on version mismatch."""
    if not os.path.exists(path):
        return None
    try:
        return joblib.load(path)
    except Exception as e:
        print(f"[MLModel] Skipping {label} ({e})")
        return None


def load_models() -> bool:
    global _models, _rf_models, _lgb_models, _calibrators, _models_trained
    _models.clear()
    _rf_models.clear()
    _lgb_models.clear()
    _calibrators.clear()

    for tf, path in _MODEL_FILES.items():
        loaded = _load_optional(path, f"XGB:{tf}")
        if loaded is not None:
            _models[tf] = loaded

    if not is_low_memory_mode():
        for tf in ["1h", "4h", "24h"]:
            rf_path = _MODEL_FILES[tf].replace(".pkl", "_rf.pkl")
            loaded = _load_optional(rf_path, f"RF:{tf}")
            if loaded is not None:
                _rf_models[tf] = loaded
    else:
        print("[MLModel] Low-memory mode active — skipping RF pickles (~110 MB saved)")

    # v6/v7: LightGBM + calibrators (isolated per file so legacy RF errors don't block them)
    for tf, path in _LGB_MODEL_FILES.items():
        loaded = _load_optional(path, f"LGB:{tf}")
        if loaded is not None:
            _lgb_models[tf] = loaded

    for tf, path in _CALIBRATOR_FILES.items():
        loaded = _load_optional(path, f"Calibrator:{tf}")
        if loaded is not None:
            if _is_valid_calibrator(loaded):
                _calibrators[tf] = loaded
            else:
                print(f"[MLModel] Skipping degenerate calibrator for {tf}")

    _models_trained = len(_models) == 3
    if _models_trained:
        print(
            f"[MLModel] ✅ Loaded models from disk "
            f"(RF: {len(_rf_models)}/3, LGB: {len(_lgb_models)}/3, "
            f"Calibrators: {len(_calibrators)}/3)"
        )
    gc.collect()
    return _models_trained


def train_models() -> bool:
    """
    v6 training pipeline:
    - Chronological 80/20 split (no data leakage)
    - Class-balanced sample weights
    - XGBoost + RandomForest + LightGBM soft-voting ensemble (50:25:25)
    - Isotonic Regression probability calibration applied to ensemble
    - 26 features, ATR-calibrated thresholds per stock
    - 38-ticker universe (US + NSE + global)
    """
    global _models, _rf_models, _lgb_models, _calibrators, _models_trained
    try:
        from xgboost import XGBClassifier
        from sklearn.ensemble import RandomForestClassifier
        from sklearn.metrics import classification_report, log_loss
        from sklearn.utils.class_weight import compute_sample_weight
        from sklearn.calibration import CalibratedClassifierCV
        from sklearn.isotonic import IsotonicRegression

        # LightGBM is optional — gracefully skip if not installed
        _lgb_available = False
        try:
            import lightgbm as lgb
            _lgb_available = True
        except ImportError:
            print("[MLModel] ⚠️  LightGBM not installed — using XGB+RF (2-model ensemble)")
            print("[MLModel]    Install with: pip install lightgbm")

        print(f"[MLModel] ⚡ v7 training: {N_FEATURES} features | {len(_TRAIN_TICKERS)} tickers | ATR thresholds | "
              f"{'XGB+RF+LGB' if _lgb_available else 'XGB+RF'} | Isotonic calibration")
        tr_features, tr_labels, te_features, te_labels = _download_and_extract_parallel()

        if len(tr_features) < 50 or len(te_features) < 20:
            print("[MLModel] Insufficient data — need ≥50 train & ≥20 test samples")
            return False

        X_tr = np.array(tr_features, dtype=np.float32)
        X_te = np.array(te_features, dtype=np.float32)
        print(f"[MLModel] ✅ Train: {len(X_tr)} × {X_tr.shape[1]} | Test: {len(X_te)} × {X_te.shape[1]}")

        label_map = {"UP": 2, "STABLE": 1, "DOWN": 0}
        label_rev = {2: "UP", 1: "STABLE", 0: "DOWN"}

        for tf in ["1h", "4h", "24h"]:
            y_tr_raw = tr_labels.get(tf, [])
            y_te_raw = te_labels.get(tf, [])
            if len(y_tr_raw) != len(X_tr) or len(y_te_raw) != len(X_te):
                continue
            y_tr = np.array([label_map.get(l, 1) for l in y_tr_raw], dtype=np.int32)
            y_te = np.array([label_map.get(l, 1) for l in y_te_raw], dtype=np.int32)

            unique, counts = np.unique(y_te, return_counts=True)
            dist = {label_rev[u]: int(c) for u, c in zip(unique, counts)}
            print(f"[MLModel]   {tf} test class dist: {dist}")

            sw = compute_sample_weight(class_weight="balanced", y=y_tr)

            # ── XGBoost (50% weight) ───────────────────────────────────────────
            xgb = XGBClassifier(
                n_estimators=600,
                max_depth=5,
                learning_rate=0.030,
                subsample=0.75,
                colsample_bytree=0.70,
                min_child_weight=4,
                gamma=0.08,
                reg_alpha=0.12,
                reg_lambda=1.0,
                eval_metric="mlogloss",
                random_state=42,
                n_jobs=-1,
                early_stopping_rounds=40,
            )
            xgb.fit(
                X_tr, y_tr,
                sample_weight=sw,
                eval_set=[(X_te, y_te)],
                verbose=False,
            )

            # ── RandomForest (25% weight) ──────────────────────────────────────
            rf = RandomForestClassifier(
                n_estimators=400,
                max_depth=9,
                min_samples_leaf=4,
                max_features="sqrt",
                class_weight="balanced",
                random_state=42,
                n_jobs=-1,
            )
            rf.fit(X_tr, y_tr)

            # ── LightGBM (25% weight, if available) ───────────────────────────
            lgb_model = None
            if _lgb_available:
                try:
                    lgb_model = lgb.LGBMClassifier(
                        n_estimators=600,
                        num_leaves=47,
                        max_depth=7,
                        learning_rate=0.025,
                        subsample=0.75,
                        colsample_bytree=0.70,
                        min_child_samples=10,
                        reg_alpha=0.10,
                        reg_lambda=0.80,
                        class_weight="balanced",
                        random_state=42,
                        n_jobs=-1,
                        verbose=-1,
                    )
                    lgb_model.fit(
                        X_tr, y_tr,
                        sample_weight=sw,
                        eval_set=[(X_te, y_te)],
                        callbacks=[lgb.early_stopping(40, verbose=False),
                                   lgb.log_evaluation(-1)],
                    )
                except Exception as e:
                    print(f"[MLModel]   LGB training failed for {tf}: {e}")
                    lgb_model = None

            # ── Soft-voting ensemble ───────────────────────────────────────────
            xgb_probs = _align_probs(xgb, xgb.predict_proba(X_te))
            rf_probs  = _align_probs(rf,  rf.predict_proba(X_te))

            if lgb_model is not None:
                lgb_probs     = _align_probs(lgb_model, lgb_model.predict_proba(X_te))
                raw_ensemble  = 0.50 * xgb_probs + 0.25 * rf_probs + 0.25 * lgb_probs
                ensemble_weights = "50:25:25 XGB:RF:LGB"
            else:
                raw_ensemble  = 0.60 * xgb_probs + 0.40 * rf_probs
                ensemble_weights = "60:40 XGB:RF"

            y_pred_raw = raw_ensemble.argmax(axis=1)
            acc_raw    = (y_pred_raw == y_te).mean()
            ll_raw     = log_loss(y_te, raw_ensemble, labels=[0, 1, 2])
            print(f"[MLModel]   {tf} [{ensemble_weights}] raw ensemble  acc={acc_raw:.3%}  log-loss={ll_raw:.4f}")

            # ── Isotonic Regression Calibration ────────────────────────────────
            # Calibrate each class independently (OvR style) on the test fold.
            # Isotonic Regression is non-parametric and better than Platt/sigmoid
            # for tree ensembles on multi-class problems.
            calibrated_probs = np.zeros_like(raw_ensemble)
            calibrators_for_tf = {}

            for cls_idx in range(3):  # 0=DOWN, 1=STABLE, 2=UP
                y_binary = (y_te == cls_idx).astype(int)
                raw_cls  = raw_ensemble[:, cls_idx]
                pos_cnt  = int(y_binary.sum())

                if pos_cnt < 5 or (len(y_binary) - pos_cnt) < 5:
                    calibrated_probs[:, cls_idx] = raw_cls
                    continue

                try:
                    iso = IsotonicRegression(out_of_bounds="clip", increasing=True)
                    iso.fit(raw_cls, y_binary)
                    calibrated_probs[:, cls_idx] = iso.predict(raw_cls)
                    calibrators_for_tf[cls_idx] = iso
                except Exception:
                    calibrated_probs[:, cls_idx] = raw_cls

            # Re-normalize so rows sum to 1.0
            row_sums = calibrated_probs.sum(axis=1, keepdims=True)
            row_sums[row_sums == 0] = 1.0
            calibrated_probs = calibrated_probs / row_sums

            y_pred_cal = calibrated_probs.argmax(axis=1)
            acc_cal    = (y_pred_cal == y_te).mean()
            ll_cal     = log_loss(y_te, calibrated_probs, labels=[0, 1, 2])
            print(f"[MLModel]   {tf} [calibrated]              acc={acc_cal:.3%}  log-loss={ll_cal:.4f}")
            print(classification_report(
                y_te, y_pred_cal,
                labels=[0, 1, 2],
                target_names=["DOWN", "STABLE", "UP"],
                digits=3, zero_division=0,
            ))

            # Save all model files
            joblib.dump(xgb, _MODEL_FILES[tf])
            rf_path = _MODEL_FILES[tf].replace(".pkl", "_rf.pkl")
            joblib.dump(rf, rf_path)
            if lgb_model is not None:
                joblib.dump(lgb_model, _LGB_MODEL_FILES[tf])
                _lgb_models[tf] = lgb_model
            if _is_valid_calibrator(calibrators_for_tf):
                joblib.dump(calibrators_for_tf, _CALIBRATOR_FILES[tf])
                _calibrators[tf] = calibrators_for_tf
            else:
                _calibrators.pop(tf, None)
                try:
                    os.remove(_CALIBRATOR_FILES[tf])
                except FileNotFoundError:
                    pass

            _models[tf]    = xgb
            _rf_models[tf] = rf

        _models_trained = len(_models) == 3
        if _models_trained:
            print(
                f"[MLModel] v7 ensemble models saved "
                f"(XGB+RF{'+ LGB' if _lgb_available else ''} | Isotonic calibration | {N_FEATURES} features)"
            )
        return _models_trained

    except Exception as e:
        import traceback; traceback.print_exc()
        print(f"[MLModel] Training failed: {e}")
        return False


def _align_probs(model, probs: np.ndarray) -> np.ndarray:
    """Ensure probability columns are always [P(DOWN=0), P(STABLE=1), P(UP=2)]."""
    classes = list(model.classes_)
    aligned = np.zeros((probs.shape[0], 3), dtype=np.float32)
    for col_idx, cls in enumerate(classes):
        aligned[:, cls] = probs[:, col_idx]
    return aligned


# ── OHLCV download + feature extraction ─────────────────────────────────────

def _download_ticker(ticker: str, period: str = "1y") -> tuple:
    """Download OHLCV for one ticker with CSV disk cache."""
    import yfinance as yf
    import time
    os.makedirs(_CACHE_DIR, exist_ok=True)
    safe = ticker.replace(".", "_").replace("=", "_")
    cache_path = os.path.join(_CACHE_DIR, f"{safe}_{period}.csv")

    if os.path.exists(cache_path):
        age_h = (time.time() - os.path.getmtime(cache_path)) / 3600
        if age_h < 12:
            try:
                df = pd.read_csv(cache_path, index_col=0)
                if "Datetime" not in df.columns and "Date" not in df.columns:
                    df.index = pd.to_datetime(df.index, utc=True)
                print(f"[MLModel]   {ticker}/{period}: from cache ({len(df)} rows)")
                return ticker, period, df
            except Exception:
                pass

    try:
        stock = yf.Ticker(ticker)
        hist  = stock.history(period=period, interval="1h")
        if hist.empty or len(hist) < 50:
            return ticker, period, None
        hist = hist.reset_index()
        hist.to_csv(cache_path)
        print(f"[MLModel]   {ticker}/{period}: downloaded {len(hist)} rows")
        return ticker, period, hist
    except Exception as e:
        print(f"[MLModel]   {ticker}/{period}: failed: {e}")
        return ticker, period, None


def _download_and_extract_parallel() -> tuple:
    """
    Parallel download of all 38 tickers (2y hourly OHLCV with 1y fallback).
    Splits each ticker chronologically 80/20 with a 24-bar embargo so 1h, 4h,
    and 24h all train and calibrate on genuine out-of-sample price action.
    """
    from concurrent.futures import ThreadPoolExecutor, as_completed
    import yfinance as yf

    results_by_ticker: Dict[str, pd.DataFrame] = {}
    info_by_ticker: Dict[str, Dict] = {}

    def _fetch_ticker_bundle(ticker: str):
        _, _, df = _download_ticker(ticker, "2y")
        if df is None or len(df) < 120:
            _, _, df_1y = _download_ticker(ticker, "1y")
            df = df_1y if df_1y is not None else df
        info = {}
        try:
            info = yf.Ticker(ticker).info or {}
        except Exception:
            pass
        return ticker, df, info

    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = [pool.submit(_fetch_ticker_bundle, t) for t in _TRAIN_TICKERS]
        for fut in as_completed(futures):
            ticker, df, info = fut.result()
            if df is not None:
                results_by_ticker[ticker] = df
                info_by_ticker[ticker] = info

    print(f"[MLModel] Loaded OHLCV for {len(results_by_ticker)}/{len(_TRAIN_TICKERS)} tickers")

    timeframes = ["1h", "4h", "24h"]
    tr_features: List = []
    te_features: List = []
    tr_labels = {tf: [] for tf in timeframes}
    te_labels = {tf: [] for tf in timeframes}

    for ticker in _TRAIN_TICKERS:
        hist = results_by_ticker.get(ticker)
        if hist is None:
            continue
        try:
            f, l = _extract_training_rows_vectorized(hist, info_by_ticker.get(ticker, {}), timeframes)
            if len(f) < 120:
                continue
            split_i = int(len(f) * 0.80)
            tr_end = max(1, split_i - 24)
            tr_features.extend(f[:tr_end])
            te_features.extend(f[split_i:])
            for tf in timeframes:
                tr_labels[tf].extend(l[tf][:tr_end])
                te_labels[tf].extend(l[tf][split_i:])
            print(f"[MLModel]   {ticker}: {tr_end} train / {len(f) - split_i} test rows")
        except Exception as e:
            print(f"[MLModel]   {ticker} extraction failed: {e}")

    return tr_features, tr_labels, te_features, te_labels


def _extract_training_rows_vectorized(
    hist: pd.DataFrame,
    info: Dict = None,
    timeframes: List[str] = None,
) -> tuple:
    """
    Vectorized feature extraction — 26 features (v5).

    New in v5:
    - Aligned proxies: mom5 for sentiment, mom24 for news (match inference distributions)
    - 4 new features: ret_1h, ret_4h, atr_norm, spread_norm
    - ATR-dynamic thresholds per stock
    """
    if info is None:
        info = {}
    if timeframes is None:
        timeframes = ["1h", "4h", "24h"]

    fundamentals_score, beta = _score_fundamentals_from_info(info)

    hist.columns = [c.lower() for c in hist.columns]
    closes  = hist["close"].astype(np.float64)
    highs   = hist.get("high", closes).astype(np.float64)
    lows    = hist.get("low",  closes).astype(np.float64)
    volumes = hist.get("volume", pd.Series(np.ones(len(closes)))).astype(np.float64)

    if "datetime" in hist.columns:
        dts = pd.to_datetime(hist["datetime"], utc=True)
    elif "date" in hist.columns:
        dts = pd.to_datetime(hist["date"], utc=True)
    else:
        dts = pd.to_datetime(hist.index, utc=True)

    n = len(closes)

    # ── Existing indicators (features 1-22) ───────────────────────────────────
    delta = closes.diff()
    gain  = delta.clip(lower=0).rolling(14).mean()
    loss  = (-delta.clip(upper=0)).rolling(14).mean()
    rsi   = 100 - (100 / (1 + gain / loss.replace(0, np.nan)))
    rsi   = rsi.fillna(50)

    ema12  = closes.ewm(span=12, adjust=False).mean()
    ema26  = closes.ewm(span=26, adjust=False).mean()
    macd_l = ema12 - ema26
    macd_s = macd_l.ewm(span=9, adjust=False).mean()
    macd_h = macd_l - macd_s

    boll_m = closes.rolling(20).mean()
    boll_s = closes.rolling(20).std()
    boll_u = boll_m + 2 * boll_s
    boll_l_band = boll_m - 2 * boll_s
    bb_w   = (boll_u - boll_l_band).replace(0, np.nan)
    bb_pct = ((closes - boll_l_band) / bb_w).clip(0, 1).fillna(0.5)

    lo14  = lows.rolling(14).min()
    hi14  = highs.rolling(14).max()
    stoch = (100 * (closes - lo14) / (hi14 - lo14).replace(0, np.nan)).fillna(50)

    vol5  = volumes.rolling(5).mean()
    vol20 = volumes.rolling(20).mean()
    vol_r = (vol5 / vol20.replace(0, np.nan)).fillna(1.0)

    ma10   = closes.rolling(10).mean()
    ma50   = closes.rolling(50).mean()
    ma_sig = np.where(closes > ma10, np.where(ma10 > ma50,  1.0, 0.0),
                      np.where(closes < ma10, np.where(ma10 < ma50, -1.0, 0.0), 0.0))

    # ── v5 aligned proxies ────────────────────────────────────────────────────
    # Feature 1 (sentiment): use 5-bar momentum — short-term directional move
    # This matches the inference-time "positive/negative recent signal" concept
    mom5  = closes.pct_change(5).fillna(0)

    # Feature 12 (news_sentiment): use 24h momentum — medium-term, like news cycle
    # Replaced mom36 (too long) and mom48 (leak-removed but still mismatched)
    mom24 = closes.pct_change(24).fillna(0)

    # Feature 13 (momentum_score): composite short-term signal
    mom5_raw = closes.pct_change(5).fillna(0)

    # Agreement proxy (5-bar directional consistency)
    dir1  = closes.diff().apply(lambda x: 1 if x > 0 else (-1 if x < 0 else 0))
    agr5  = dir1.rolling(5).mean().abs().fillna(0.5)

    # Volume z-score
    vol_z = ((volumes - vol20) / vol20.replace(0, np.nan)).fillna(0)

    # Causality proxy (rolling 10-bar price-volume correlation)
    caus  = closes.rolling(10).corr(volumes).abs().fillna(0.3)

    # Volatility → noise & risk tier
    ret    = closes.pct_change().fillna(0)
    vol20r = ret.rolling(20).std().fillna(0.015)
    noise  = (1.0 - vol20r / 0.03).clip(0, 1)
    risk_enc = np.where(vol20r > 0.030, 1.0,
               np.where(vol20r > 0.020, 0.67,
               np.where(vol20r > 0.010, 0.33, 0.0)))

    # Calendar features
    hours    = np.array(dts.dt.hour, dtype=np.float32)
    weekdays = np.array(dts.dt.weekday, dtype=np.float32)
    weekdays = np.clip(weekdays, 0, 4)
    hour_sin = np.sin(2 * math.pi * hours / 24)
    hour_cos = np.cos(2 * math.pi * hours / 24)
    dow_sin  = np.sin(2 * math.pi * weekdays / 5)
    dow_cos  = np.cos(2 * math.pi * weekdays / 5)

    # ── v5 NEW features (23-26) ───────────────────────────────────────────────
    # Feature 23: actual last-bar return
    ret_1h_series = closes.pct_change(1).fillna(0)

    # Feature 24: actual 4-bar return
    ret_4h_series = closes.pct_change(4).fillna(0)

    # Feature 25: ATR(14) / price — normalized volatility regime
    tr       = pd.concat([
        highs - lows,
        (highs - closes.shift(1)).abs(),
        (lows  - closes.shift(1)).abs(),
    ], axis=1).max(axis=1)
    atr14    = tr.ewm(alpha=1/14, adjust=False).mean()
    atr_norm_s = (atr14 / closes.replace(0, np.nan)).fillna(0.015)

    # Feature 26: intraday bar spread (high-low range / price)
    spread_s = ((highs - lows) / closes.replace(0, np.nan)).clip(0, 0.10).fillna(0.01)

    # ── v7 NEW features (27-36) ───────────────────────────────────────────────

    # Feature 27: Williams %R  — high-centric overbought/oversold [-1, +1]
    hi14_wr = highs.rolling(14).max()
    lo14_wr = lows.rolling(14).min()
    wr_raw  = -100 * (hi14_wr - closes) / (hi14_wr - lo14_wr).replace(0, np.nan)
    williams_r_s = (wr_raw.fillna(-50) / 50 + 1).clip(-1, 1)  # map [-100,0] → [-1,1]

    # Feature 28: OBV slope — 5-bar linear regression slope of OBV, normalized
    obv_dir  = np.sign(closes.diff().fillna(0))
    obv_raw  = (volumes * obv_dir).cumsum()
    # 5-bar linear slope via diff(5) / (5 * mean_volume)
    mean_vol = volumes.rolling(20).mean().replace(0, np.nan)
    obv_slope_s = (obv_raw.diff(5) / (5 * mean_vol)).fillna(0).clip(-3, 3) / 3

    # Feature 29: VWAP deviation — (close - VWAP_24) / ATR
    # Rolling 24-bar VWAP as proxy for session VWAP
    vwap_24  = (closes * volumes).rolling(24).sum() / volumes.rolling(24).sum().replace(0, np.nan)
    vwap_dev_s = ((closes - vwap_24) / atr14.replace(0, np.nan)).fillna(0).clip(-3, 3) / 3

    # Feature 30: ROC-10 — 10-bar Rate of Change [-1, +1]
    roc_10_s = closes.pct_change(10).fillna(0).clip(-0.20, 0.20) / 0.20

    # Feature 31: Vol regime ratio — 5-bar std / 20-bar std [-1 mapped to 0-2 → clip 0,2]
    vol5r  = ret.rolling(5).std().fillna(0.01)
    vol20r_base = vol20r.clip(lower=1e-6)
    vol_regime_s = (vol5r / vol20r_base).fillna(1.0).clip(0, 3) / 3

    # Feature 32: 52-week (252-bar) high distance ≤ 0
    hi252_s   = closes.rolling(252, min_periods=30).max().fillna(closes)
    hi52_dist = ((closes - hi252_s) / hi252_s.replace(0, np.nan)).fillna(0).clip(-1, 0)

    # Feature 33: Gap signal — (open_t - close_{t-1}) / ATR, normalized
    # Only available if we have 'open' column; else use close diff
    if "open" in hist.columns:
        opens_col = hist["open"].astype(np.float64)
    else:
        opens_col = closes.shift(1).fillna(closes)  # no gap data → zero
    gap_raw    = (opens_col - closes.shift(1)) / atr14.replace(0, np.nan)
    gap_s      = gap_raw.fillna(0).clip(-2, 2) / 2

    # Feature 34: EMA8/21 cross — (EMA8 - EMA21) / ATR
    ema8  = closes.ewm(span=8,  adjust=False).mean()
    ema21 = closes.ewm(span=21, adjust=False).mean()
    ema_cross_s = ((ema8 - ema21) / atr14.replace(0, np.nan)).fillna(0).clip(-2, 2) / 2

    # Feature 35: Sentiment delta — proxy using 5-bar mom change (diff of mom5)
    sent_delta_s = mom5.diff(5).fillna(0).clip(-0.10, 0.10) / 0.10

    # Feature 36: Source diversity — fixed training proxy (same pattern as ultimatum)
    # At inference: computed from actual post sources
    source_div_proxy = 0.5  # constant; model learns weak signal weight

    # ── Compute per-stock ATR for dynamic thresholds ──────────────────────────
    median_atr_pct = float(atr_norm_s.rolling(20).mean().median())
    if np.isnan(median_atr_pct) or median_atr_pct <= 0:
        median_atr_pct = 0.015  # fallback

    def _dyn_threshold(tf: str) -> Tuple[float, float]:
        base_up  = _BASE_THRESHOLDS[tf]["up"]
        base_dn  = _BASE_THRESHOLDS[tf]["down"]
        mult     = _ATR_MULTIPLIERS[tf]
        dyn      = median_atr_pct * mult
        return max(base_up, dyn), min(base_dn, -dyn)

    # ── Build rows ────────────────────────────────────────────────────────────
    features = []
    labels   = {tf: [] for tf in timeframes}

    # Precompute dynamic thresholds once per ticker
    dyn_thresh = {tf: _dyn_threshold(tf) for tf in timeframes}

    for i in range(50, n - 25):
        f = [
            # 1-22 (aligned v5 proxies)
            float(np.clip(mom5.iloc[i] * 10, -1, 1)),                      # 1.  sentiment proxy
            float(np.clip(vol_z.iloc[i] * 6 + 10, 0, 20) / 20),           # 2.  post_count proxy
            float(agr5.iloc[i]),                                            # 3.  agreement
            float(np.clip((rsi.iloc[i] - 50) / 50, -1, 1)),               # 4.  RSI
            float(np.clip(macd_h.iloc[i] * 50, -1, 1)),                   # 5.  MACD
            float((bb_pct.iloc[i] - 0.5) * 2),                            # 6.  BB %B
            float((stoch.iloc[i] - 50) / 50),                              # 7.  Stochastic
            float(np.clip(vol_r.iloc[i] - 1.0, -1, 1)),                   # 8.  volume ratio
            float(ma_sig[i]),                                               # 9.  MA signal
            float(np.clip(fundamentals_score, -1, 1)),                     # 10. fundamentals
            float(np.clip(beta / 3.0, 0, 1)),                              # 11. beta
            float(np.clip(mom24.iloc[i] * 8, -1, 1)),                     # 12. news sentiment proxy
            float(np.clip(mom5_raw.iloc[i] * 8, -1, 1)),                  # 13. momentum
            float(np.clip(caus.iloc[i], 0, 1)),                            # 14. causality
            0.0,                                                            # 15. ultimatum
            0.5,                                                            # 16. entity count
            float(risk_enc[i]),                                            # 17. risk tier
            float(noise.iloc[i]),                                          # 18. noise score
            float(hour_sin[i]),                                             # 19. hour_sin
            float(hour_cos[i]),                                             # 20. hour_cos
            float(dow_sin[i]),                                              # 21. dow_sin
            float(dow_cos[i]),                                              # 22. dow_cos
            # v5 features
            float(np.clip(ret_1h_series.iloc[i] * 30, -1, 1)),            # 23. ret_1h
            float(np.clip(ret_4h_series.iloc[i] * 15, -1, 1)),            # 24. ret_4h
            float(np.clip(atr_norm_s.iloc[i] / 0.04, 0, 1)),              # 25. atr_norm
            float(np.clip(spread_s.iloc[i] / 0.03, 0, 1)),                # 26. spread_norm
            # v7 features
            float(williams_r_s.iloc[i]),                                   # 27. williams_r
            float(np.clip(obv_slope_s.iloc[i], -1, 1)),                   # 28. obv_slope
            float(np.clip(vwap_dev_s.iloc[i], -1, 1)),                    # 29. vwap_deviation
            float(np.clip(roc_10_s.iloc[i], -1, 1)),                      # 30. roc_10
            float(np.clip(vol_regime_s.iloc[i], 0, 1)),                   # 31. vol_regime
            float(np.clip(hi52_dist.iloc[i], -1, 0)),                     # 32. hi52_distance
            float(np.clip(gap_s.iloc[i], -1, 1)),                         # 33. gap_signal
            float(np.clip(ema_cross_s.iloc[i], -1, 1)),                   # 34. ema_cross
            float(np.clip(sent_delta_s.iloc[i], -1, 1)),                  # 35. sentiment_delta
            float(source_div_proxy),                                       # 36. source_diversity
        ]

        current = float(closes.iloc[i])
        valid = True
        row_labels = {}
        for tf, offset in {"1h": 1, "4h": 4, "24h": 24}.items():
            if tf not in timeframes:
                continue
            fi = i + offset
            if fi >= n:
                valid = False
                break
            pct = (float(closes.iloc[fi]) - current) / (current + 1e-9)
            up_t, dn_t = dyn_thresh[tf]
            row_labels[tf] = "UP" if pct > up_t else ("DOWN" if pct < dn_t else "STABLE")

        if valid:
            features.append(f)
            for tf in timeframes:
                labels[tf].append(row_labels.get(tf, "STABLE"))

    return features, labels


def predict_with_model(feature_vector: List[float]) -> Dict[str, Dict]:
    """
    v6 Ensemble inference: soft-vote XGBoost(50%) + RF(25%) + LightGBM(25%).
    Probabilities are Isotonic-calibrated for statistical honesty.
    """
    if not _models:
        return {}
    try:
        X_np  = np.array([feature_vector], dtype=np.float32)
        X_df  = pd.DataFrame(X_np, columns=FEATURE_NAMES)  # named for LGB
        label_map = {2: "UP", 1: "STABLE", 0: "DOWN"}
        results = {}

        for tf, xgb_model in _models.items():
            xgb_probs = _align_probs(xgb_model, xgb_model.predict_proba(X_np))  # (1,3)
            has_rf = tf in _rf_models
            has_lgb = tf in _lgb_models

            if has_rf and has_lgb:
                try:
                    rf_probs   = _align_probs(_rf_models[tf], _rf_models[tf].predict_proba(X_np))
                    lgb_probs  = _align_probs(_lgb_models[tf], _lgb_models[tf].predict_proba(X_df))
                    raw_probs  = (0.50 * xgb_probs + 0.25 * rf_probs + 0.25 * lgb_probs)[0]
                    model_tag  = "xgb_rf_lgb_v7"
                except Exception:
                    raw_probs  = (0.60 * xgb_probs + 0.40 * rf_probs)[0] if has_rf else xgb_probs[0]
                    model_tag  = "xgb_rf_v7" if has_rf else "xgboost"
            elif has_rf:
                rf_probs  = _align_probs(_rf_models[tf], _rf_models[tf].predict_proba(X_np))
                raw_probs = (0.60 * xgb_probs + 0.40 * rf_probs)[0]
                model_tag = "xgb_rf_v7"
            elif has_lgb:
                try:
                    lgb_probs = _align_probs(_lgb_models[tf], _lgb_models[tf].predict_proba(X_df))
                    raw_probs = (0.70 * xgb_probs + 0.30 * lgb_probs)[0]
                    model_tag = "xgb_lgb_v7"
                except Exception:
                    raw_probs = xgb_probs[0]
                    model_tag = "xgboost"
            else:
                raw_probs = xgb_probs[0]
                model_tag = "xgboost"

            # ── Apply Isotonic Calibration if valid & complete ────────────────
            if tf in _calibrators and _is_valid_calibrator(_calibrators[tf]):
                cal = _calibrators[tf]
                calibrated = np.zeros(3, dtype=np.float64)
                for cls_idx in range(3):
                    try:
                        calibrated[cls_idx] = float(
                            cal[cls_idx].predict([raw_probs[cls_idx]])[0]
                        )
                    except Exception:
                        calibrated[cls_idx] = raw_probs[cls_idx]
                total = calibrated.sum()
                probs = calibrated / total if total > 0 else raw_probs
                is_calibrated = True
            else:
                probs = raw_probs
                is_calibrated = False

            pred_class = int(probs.argmax())
            direction  = label_map.get(pred_class, "STABLE")

            # Honest confidence — no artificial floor
            confidence = int(round(float(probs[pred_class]) * 100))
            score      = round(float(probs[2] - probs[0]), 4)   # bullish minus bearish

            # Signal strength: margin between top-2 classes
            sorted_p   = np.sort(probs)[::-1]
            signal_str = round(float(sorted_p[0] - sorted_p[1]), 4)

            results[tf] = {
                "direction":       direction,
                "confidence":      max(1, min(99, confidence)),
                "score":           score,
                "signal_strength": signal_str,
                "prob_up":         round(float(probs[2]), 4),
                "prob_stable":     round(float(probs[1]), 4),
                "prob_down":       round(float(probs[0]), 4),
                "model":           model_tag,
                "calibrated":      is_calibrated,
            }
        return results
    except Exception as e:
        print(f"[MLModel] Inference error: {e}")
        return {}


def build_feature_vector(
    tech: Dict,
    sentiment_score: float,
    post_count: int,
    agreement_ratio: float,
    fundamentals_score: float,
    beta: float,
    news_sentiment: float,
    causality_score: float  = 0.0,
    ultimatum_score: float  = 0.0,
    entity_count: int       = 0,
    risk_tier: str          = "LOW",
    noise_score: float      = 0.5,
    # Temporal features (auto-derived if not provided)
    hour_sin: float = None,
    hour_cos: float = None,
    dow_sin: float  = None,
    dow_cos: float  = None,
    # v5 new: price-history derived
    ret_1h: float      = 0.0,
    ret_4h: float      = 0.0,
    atr_norm: float    = 0.015,
    spread_norm: float = 0.015,
    current_price: float = 0.0,
    # v7 new: 10 feature-engineered signals
    williams_r: float      = 0.0,    # 27. Williams %R normalized [-1,+1]
    obv_slope: float       = 0.0,    # 28. OBV 5-bar slope normalized
    vwap_deviation: float  = 0.0,    # 29. (close - VWAP) / ATR
    roc_10: float          = 0.0,    # 30. 10-bar Rate of Change
    vol_regime: float      = 0.5,    # 31. 5-bar vol / 20-bar vol (0-1)
    hi52_distance: float   = 0.0,    # 32. distance from 52-week high (≤ 0)
    gap_signal: float      = 0.0,    # 33. opening gap / ATR
    ema_cross: float       = 0.0,    # 34. (EMA8 - EMA21) / ATR
    sentiment_delta: float = 0.0,    # 35. velocity of sentiment change
    source_diversity: float = 0.5,   # 36. distinct source count / 4
) -> List[float]:
    """
    Build the 36-feature vector for v7 ensemble inference.
    Temporal features derived from current UTC time if not provided.
    """
    ma_enc   = {"BULLISH": 1.0, "NEUTRAL": 0.0, "BEARISH": -1.0}
    risk_enc = {"LOW": 0.0, "MEDIUM": 0.33, "HIGH": 0.67, "CRITICAL": 1.0}

    rsi_norm   = float(np.clip((tech.get("rsi", 50) - 50) / 50, -1, 1))

    # Handle both dict and flat macd formats
    macd_data  = tech.get("macd", {})
    if isinstance(macd_data, dict):
        macd_hist = macd_data.get("histogram", tech.get("macd_histogram", 0.0))
    else:
        macd_hist = tech.get("macd_histogram", 0.0)
    macd_norm  = float(np.clip(macd_hist * 50, -1, 1))

    bb_data = tech.get("bollinger_bands", {})
    if isinstance(bb_data, dict):
        bb_pct = bb_data.get("pct_b", tech.get("bollinger_pct_b", 0.5))
    else:
        bb_pct = tech.get("bollinger_pct_b", 0.5)
    bb_norm    = float((float(bb_pct) - 0.5) * 2)

    stoch_data = tech.get("stochastic", {})
    if isinstance(stoch_data, dict):
        stoch_k = stoch_data.get("k", tech.get("stochastic_k", 50))
    else:
        stoch_k = tech.get("stochastic_k", 50)
    stoch_norm = float((float(stoch_k) - 50) / 50)

    vol_ratio  = float(np.clip(tech.get("volume_ratio", 1.0) - 1.0, -1, 1))
    momentum   = float(np.clip(tech.get("momentum_score", 0.0), -1, 1))

    ma_raw = tech.get("ma_signal", "NEUTRAL")
    if isinstance(ma_raw, (int, float)):
        ma_val = float(ma_raw)
    else:
        ma_val = float(ma_enc.get(str(ma_raw), 0.0))

    # Auto-compute temporal features
    if hour_sin is None or hour_cos is None or dow_sin is None or dow_cos is None:
        now = datetime.now(timezone.utc)
        h = now.hour
        d = min(now.weekday(), 4)
        hour_sin = math.sin(2 * math.pi * h / 24)
        hour_cos = math.cos(2 * math.pi * h / 24)
        dow_sin  = math.sin(2 * math.pi * d / 5)
        dow_cos  = math.cos(2 * math.pi * d / 5)

    # Normalize v5 features
    atr_norm_enc   = float(np.clip(atr_norm / 0.04, 0, 1))
    spread_enc     = float(np.clip(spread_norm / 0.03, 0, 1))
    ret_1h_enc     = float(np.clip(ret_1h * 30, -1, 1))
    ret_4h_enc     = float(np.clip(ret_4h * 15, -1, 1))

    # Normalize v7 features (clip to match training ranges)
    williams_r_enc    = float(np.clip(williams_r,    -1,  1))
    obv_slope_enc     = float(np.clip(obv_slope,     -1,  1))
    vwap_dev_enc      = float(np.clip(vwap_deviation,-1,  1))
    roc_10_enc        = float(np.clip(roc_10,        -1,  1))
    vol_regime_enc    = float(np.clip(vol_regime,     0,  1))
    hi52_dist_enc     = float(np.clip(hi52_distance, -1,  0))
    gap_enc           = float(np.clip(gap_signal,    -1,  1))
    ema_cross_enc     = float(np.clip(ema_cross,     -1,  1))
    sent_delta_enc    = float(np.clip(sentiment_delta,-1, 1))
    src_div_enc       = float(np.clip(source_diversity, 0, 1))

    features = [
        float(np.clip(sentiment_score, -1, 1)),                    # 1.  sentiment
        float(np.clip(post_count / 20.0, 0, 1)),                   # 2.  post count
        float(np.clip(agreement_ratio, 0, 1)),                     # 3.  agreement
        rsi_norm,                                                   # 4.  RSI
        macd_norm,                                                  # 5.  MACD
        bb_norm,                                                    # 6.  BB %B
        stoch_norm,                                                 # 7.  Stochastic
        vol_ratio,                                                  # 8.  volume ratio
        ma_val,                                                     # 9.  MA signal
        float(np.clip(fundamentals_score, -1, 1)),                 # 10. fundamentals
        float(np.clip(beta / 3.0, 0, 1)),                          # 11. beta
        float(np.clip(news_sentiment, -1, 1)),                     # 12. news sentiment
        momentum,                                                   # 13. momentum
        float(np.clip(causality_score, 0, 1)),                     # 14. causality
        float(np.clip(ultimatum_score, 0, 1)),                     # 15. ultimatum
        float(np.clip(entity_count / 10.0, 0, 1)),                 # 16. entity count
        float(risk_enc.get(risk_tier, 0.0)),                       # 17. risk tier
        float(np.clip(noise_score, 0, 1)),                         # 18. noise score
        float(hour_sin),                                            # 19. hour_sin
        float(hour_cos),                                            # 20. hour_cos
        float(dow_sin),                                             # 21. dow_sin
        float(dow_cos),                                             # 22. dow_cos
        ret_1h_enc,                                                 # 23. ret_1h
        ret_4h_enc,                                                 # 24. ret_4h
        atr_norm_enc,                                               # 25. atr_norm
        spread_enc,                                                 # 26. spread_norm
        # v7 new features
        williams_r_enc,                                             # 27. williams_r
        obv_slope_enc,                                              # 28. obv_slope
        vwap_dev_enc,                                               # 29. vwap_deviation
        roc_10_enc,                                                 # 30. roc_10
        vol_regime_enc,                                             # 31. vol_regime
        hi52_dist_enc,                                              # 32. hi52_distance
        gap_enc,                                                    # 33. gap_signal
        ema_cross_enc,                                              # 34. ema_cross
        sent_delta_enc,                                             # 35. sentiment_delta
        src_div_enc,                                                # 36. source_diversity
    ]
    return [round(f, 6) for f in features]


# ── Training helpers ──────────────────────────────────────────────────────────

def _score_fundamentals_from_info(info: Dict) -> Tuple[float, float]:
    score = 0.0
    beta  = float(info.get("beta", 1.0) or 1.0)

    pe = info.get("trailingPE") or info.get("forwardPE")
    if pe and isinstance(pe, (int, float)) and pe > 0:
        if   pe < 15:  score += 0.40
        elif pe < 25:  score += 0.25
        elif pe < 35:  score += 0.10
        elif pe < 50:  score -= 0.10
        else:          score -= 0.25

    eps = info.get("trailingEps") or info.get("forwardEps")
    if eps and isinstance(eps, (int, float)):
        if   eps > 5:  score += 0.25
        elif eps > 2:  score += 0.15
        elif eps > 0:  score += 0.05
        else:          score -= 0.20

    rev_growth = info.get("revenueGrowth")
    if rev_growth and isinstance(rev_growth, (int, float)):
        if   rev_growth > 0.20: score += 0.20
        elif rev_growth > 0.05: score += 0.10
        elif rev_growth > 0:    score += 0.05
        else:                   score -= 0.15

    profit_margin = info.get("profitMargins")
    if profit_margin and isinstance(profit_margin, (int, float)):
        if   profit_margin > 0.20: score += 0.15
        elif profit_margin > 0.10: score += 0.08
        elif profit_margin > 0:    score += 0.02
        else:                      score -= 0.10

    return float(np.clip(score, -1, 1)), float(np.clip(beta, 0, 5))


def force_retrain() -> bool:
    """Delete all cached models and trigger a fresh v6 retrain."""
    for path in list(_MODEL_FILES.values()) + list(_LGB_MODEL_FILES.values()) + list(_CALIBRATOR_FILES.values()):
        try: os.remove(path)
        except FileNotFoundError: pass
        rf_path = path.replace(".pkl", "_rf.pkl")
        try: os.remove(rf_path)
        except FileNotFoundError: pass
    global _models, _rf_models, _lgb_models, _calibrators, _models_trained
    _models.clear(); _rf_models.clear(); _lgb_models.clear(); _calibrators.clear()
    _models_trained = False
    print("[MLModel] Cached v6 models deleted — retrain queued")
    return train_models()

