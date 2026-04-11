"""
XGBoost ML Model Service
Self-trains on historical yfinance data and provides prediction inference.
Falls back to the weighted formula if model is not yet trained.

Training:
- Uses 6 months of hourly data for a basket of tickers
- Features: 13 technical + sentiment + fundamental signals
- Labels: actual price direction 1h/4h/24h later
- Models saved to data/model_{timeframe}.pkl
"""

import os
import json
import joblib
import numpy as np
import pandas as pd
from typing import Dict, List, Optional, Tuple
from datetime import datetime, timezone

_MODEL_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "models")
os.makedirs(_MODEL_DIR, exist_ok=True)

_MODEL_FILES = {
    "1h": os.path.join(_MODEL_DIR, "model_1h.pkl"),
    "4h": os.path.join(_MODEL_DIR, "model_4h.pkl"),
    "24h": os.path.join(_MODEL_DIR, "model_24h.pkl"),
}

# Tickers used for self-supervised training
_TRAIN_TICKERS = [
    "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL",
    "TSLA", "META", "NFLX", "JPM", "V",
]

# Label thresholds (% price change)
_UP_THRESHOLD = 0.003    # +0.3% = UP
_DOWN_THRESHOLD = -0.003  # -0.3% = DOWN

# Cached models in memory
_models: Dict[str, object] = {}
_models_trained: bool = False


def is_model_trained() -> bool:
    """Check if all 3 timeframe models are saved on disk."""
    return all(os.path.exists(p) for p in _MODEL_FILES.values())


def load_models() -> bool:
    """Load saved models from disk into memory."""
    global _models, _models_trained
    try:
        for tf, path in _MODEL_FILES.items():
            if os.path.exists(path):
                _models[tf] = joblib.load(path)
        _models_trained = len(_models) == 3
        if _models_trained:
            print("[MLModel] ✅ Loaded XGBoost models from disk")
        return _models_trained
    except Exception as e:
        print(f"[MLModel] Failed to load models: {e}")
        return False


def train_models() -> bool:
    """
    Self-supervised training on historical yfinance data.
    Returns True on success (models saved to disk).
    """
    global _models, _models_trained
    try:
        import yfinance as yf
        from xgboost import XGBClassifier
        from sklearn.preprocessing import LabelEncoder
        from sklearn.model_selection import train_test_split

        print("[MLModel] Starting XGBoost training on historical data...")
        all_features = []
        all_labels = {"1h": [], "4h": [], "24h": []}

        for ticker in _TRAIN_TICKERS:
            try:
                stock = yf.Ticker(ticker)
                hist = stock.history(period="6mo", interval="1h")
                if hist.empty or len(hist) < 50:
                    continue

                hist = hist.reset_index()
                feats, labels = _extract_training_rows(hist)
                if feats:
                    all_features.extend(feats)
                    for tf in ["1h", "4h", "24h"]:
                        all_labels[tf].extend(labels[tf])
                print(f"[MLModel]   {ticker}: {len(feats)} samples")
            except Exception as e:
                print(f"[MLModel]   {ticker} failed: {e}")
                continue

        if len(all_features) < 30:
            print("[MLModel] Insufficient training data - need at least 30 samples")
            return False

        X = np.array(all_features, dtype=np.float32)
        print(f"[MLModel] Total training samples: {len(X)}")

        label_encoder = LabelEncoder()
        for tf in ["1h", "4h", "24h"]:
            y_raw = all_labels[tf]
            if len(y_raw) != len(X):
                continue

            # Encode: UP=2, STABLE=1, DOWN=0
            label_map = {"UP": 2, "STABLE": 1, "DOWN": 0}
            y = np.array([label_map.get(l, 1) for l in y_raw], dtype=np.int32)

            X_train, X_test, y_train, y_test = train_test_split(
                X, y, test_size=0.2, random_state=42, stratify=y if len(set(y)) > 1 else None
            )

            model = XGBClassifier(
                n_estimators=150,
                max_depth=4,
                learning_rate=0.08,
                subsample=0.8,
                colsample_bytree=0.8,
                use_label_encoder=False,
                eval_metric="mlogloss",
                random_state=42,
                n_jobs=-1,
            )
            model.fit(X_train, y_train, eval_set=[(X_test, y_test)], verbose=False)

            test_acc = (model.predict(X_test) == y_test).mean()
            print(f"[MLModel]   {tf} model - test accuracy: {test_acc:.2%}")

            joblib.dump(model, _MODEL_FILES[tf])
            _models[tf] = model

        _models_trained = len(_models) == 3
        if _models_trained:
            print("[MLModel] All 3 models trained and saved")
        return _models_trained

    except ImportError as e:
        import traceback
        traceback.print_exc()
        print(f"[MLModel] ⚠️ Import Error: {e}")
        return False
    except Exception as e:
        import traceback
        traceback.print_exc()
        print(f"[MLModel] Training failed: {e}")
        return False


def predict_with_model(feature_vector: List[float]) -> Dict[str, Dict]:
    """
    Run XGBoost inference for all 3 timeframes.
    Returns dict of { "1h": {...}, "4h": {...}, "24h": {...} }
    """
    if not _models_trained or not _models:
        return {}

    try:
        X = np.array([feature_vector], dtype=np.float32)
        label_map = {2: "UP", 1: "STABLE", 0: "DOWN"}
        results = {}

        for tf, model in _models.items():
            probs = model.predict_proba(X)[0]  # [P(DOWN), P(STABLE), P(UP)]
            pred_class = int(model.predict(X)[0])
            direction = label_map.get(pred_class, "STABLE")

            # Confidence = probability of predicted class
            confidence = int(probs[pred_class] * 100)

            # XGBoost score: P(UP) - P(DOWN), range [-1, 1]
            score = round(float(probs[2] - probs[0]), 4)

            results[tf] = {
                "direction": direction,
                "confidence": max(30, min(95, confidence)),
                "score": score,
                "prob_up": round(float(probs[2]), 4),
                "prob_stable": round(float(probs[1]), 4),
                "prob_down": round(float(probs[0]), 4),
                "model": "xgboost",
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
) -> List[float]:
    """
    Build the 13-feature vector for XGBoost inference.
    All features normalized to roughly [-1, 1] or [0, 1].
    """
    # Encode categorical signals
    ma_enc = {"BULLISH": 1.0, "NEUTRAL": 0.0, "BEARISH": -1.0}
    bb_enc = {"OVERSOLD": 1.0, "NEUTRAL": 0.0, "OVERBOUGHT": -1.0}
    macd_enc = {"BULLISH": 1.0, "NEUTRAL": 0.0, "BEARISH": -1.0}
    obv_enc = {"RISING": 1.0, "NEUTRAL": 0.0, "FALLING": -1.0}

    rsi_norm = (tech.get("rsi", 50) - 50) / 50         # [-1, 1]
    rsi_norm = float(np.clip(rsi_norm, -1, 1))

    macd_hist = tech.get("macd", {}).get("histogram", 0.0)
    macd_norm = float(np.clip(macd_hist * 50, -1, 1))

    bb_pct = tech.get("bollinger_bands", {}).get("pct_b", 0.5)
    bb_norm = float((bb_pct - 0.5) * 2)                # [-1, 1] where 0=mid

    stoch_k = tech.get("stochastic", {}).get("k", 50)
    stoch_norm = (stoch_k - 50) / 50                    # [-1, 1]

    vol_ratio = float(np.clip(tech.get("volume_ratio", 1.0) - 1.0, -1, 1))
    momentum = float(np.clip(tech.get("momentum_score", 0.0), -1, 1))

    features = [
        float(np.clip(sentiment_score, -1, 1)),               # 1. sentiment
        float(np.clip(post_count / 20.0, 0, 1)),              # 2. post count (normalized)
        float(np.clip(agreement_ratio, 0, 1)),                  # 3. agreement
        rsi_norm,                                               # 4. RSI
        macd_norm,                                              # 5. MACD histogram
        bb_norm,                                                # 6. Bollinger %B
        stoch_norm,                                             # 7. Stochastic %K
        vol_ratio,                                              # 8. volume ratio
        float(ma_enc.get(tech.get("ma_signal", "NEUTRAL"), 0)), # 9. MA signal
        float(np.clip(fundamentals_score, -1, 1)),              # 10. fundamentals
        float(np.clip(beta / 3.0, 0, 1)),                      # 11. beta (normalized)
        float(np.clip(news_sentiment, -1, 1)),                  # 12. google news sentiment
        momentum,                                               # 13. momentum score
    ]

    return [round(f, 6) for f in features]


# ── Training helpers ────────────────────────────────────────────────────────────

def _extract_training_rows(hist: pd.DataFrame) -> Tuple[List[List[float]], Dict[str, List[str]]]:
    """
    Extract feature vectors and labels from historical OHLCV data.
    Labels are actual future price direction at 1h/4h/24h horizons.
    """
    from services.technical_indicators import compute_indicators

    features = []
    labels = {"1h": [], "4h": [], "24h": []}

    closes = hist["Close"].values
    volumes = hist["Volume"].values
    n = len(closes)

    for i in range(50, n - 25):  # need lookback + lookahead
        # Build price history slice for technical indicators
        slice_data = []
        for j in range(max(0, i - 60), i + 1):
            slice_data.append({
                "timestamp": str(j),
                "open": float(hist["Open"].iloc[j]),
                "high": float(hist["High"].iloc[j]),
                "low": float(hist["Low"].iloc[j]),
                "close": float(hist["Close"].iloc[j]),
                "volume": float(hist["Volume"].iloc[j]),
            })

        tech = compute_indicators(slice_data)

        # Dummy sentiment (neutral for training — we're training on technicals)
        fv = build_feature_vector(
            tech=tech,
            sentiment_score=0.0,
            post_count=10,
            agreement_ratio=0.5,
            fundamentals_score=0.0,
            beta=1.0,
            news_sentiment=0.0,
        )

        current = float(closes[i])
        future_horizons = {"1h": 1, "4h": 4, "24h": 24}

        row_labels = {}
        valid = True
        for tf, offset in future_horizons.items():
            future_idx = i + offset
            if future_idx >= n:
                valid = False
                break
            future_price = float(closes[future_idx])
            pct_change = (future_price - current) / current
            if pct_change > _UP_THRESHOLD:
                row_labels[tf] = "UP"
            elif pct_change < _DOWN_THRESHOLD:
                row_labels[tf] = "DOWN"
            else:
                row_labels[tf] = "STABLE"

        if valid:
            features.append(fv)
            for tf in ["1h", "4h", "24h"]:
                labels[tf].append(row_labels[tf])

    return features, labels
