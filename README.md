# GVC Intelligence Engine

> **Social Signal Financial Causality (SSFC) — 9-Layer Causal AI Platform**

A full-stack AI stock prediction system that fuses multi-source financial news & social sentiment, FinBERT + VADER NLP, Granger causality, HFT bot detection, SHAP explainability, and a calibrated 3-model ensemble (`XGBoost + RandomForest + LightGBM`) to generate **1h / 4h / 24h directional predictions**.

---

## Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                  React / Vite Frontend (:5173)                 │
│     Dashboard · Markets · Analytics · Sectors · About · Auth   │
│         Vite dev proxy: /api -> :3001 | /ws -> :8000           │
└──────────────────────────┬─────────────────────────────────────┘
                           │ REST / WebSocket
┌──────────────────────────▼─────────────────────────────────────┐
│               Node.js / Express Backend (:3001)                │
│   Rate Limiting · Proxy · Validation · Optional MongoDB Cache  │
└──────────────────────────┬─────────────────────────────────────┘
                           │ HTTP
┌──────────────────────────▼─────────────────────────────────────┐
│              Python FastAPI ML Service (:8000)                 │
│           9-Layer Prediction & Causality Pipeline              │
└────────────────────────────────────────────────────────────────┘
```

---

## 9-Layer Prediction Pipeline

| Layer | Name | What It Does |
|-------|------|--------------|
| **L1** | Data Ingestion | GDELT · Google News RSS · Yahoo Finance · SeekingAlpha Alt-News · StockTwits · Reddit (concurrent fetch with graceful per-source fallback) |
| **L2** | NLP Intelligence | `ProsusAI/finbert` + VADER + financial lexicon · Ultimatum detector · Entity & sector extraction |
| **L3** | Trust & Credibility | `TrustTracker` (rolling Bayesian per-source credibility) · Authority filter (executives, analysts, outlets) |
| **L4** | Granger Causality | `statsmodels` Granger F-test · Toda-Yamamoto Wald test · Transfer Entropy · DTW alignment · multi-lag consistency · bootstrap 95% CI |
| **L5** | ML Ensemble (v7) | `XGBoost (50%) + RandomForest (25%) + LightGBM (25%)` · Per-class Isotonic calibration · 36 engineered features · ATR-dynamic thresholds |
| **L5b** | Entity Graph | Cross-asset correlation propagation · Sector sentiment spillover |
| **L6** | HFT Bot Detection | Volume burst clustering (z-score) · Post velocity · Flow toxicity (VPIN) · Time-to-event bins |
| **L7** | Explainability | `shap.TreeExplainer` per horizon (`1h`, `4h`, `24h`) · Temporal SHAP history · Feature interaction & keyword highlights |
| **L8** | Confidence Fusion Index | 7-input weighted CFI (`0–100`, Grades `A+` to `F`) combining NLP signal, credibility, causality, diversity, volume, purity, and consensus |
| **L9** | Live Macro & Simulators | WebSocket live feed (`/ws/live/{ticker}`) · 6-sector outlook · Macro overlay (`VIX`, `SPY`, `DXY`, `10Y`) · Volatility regime · What-If scenario simulator |

---

## 36-Feature ML Vector (v7)

```
 1  sentiment_score      14  causality_score      27  williams_r
 2  post_count           15  ultimatum_score      28  obv_slope
 3  agreement_ratio      16  entity_count         29  vwap_deviation
 4  rsi                  17  risk_tier_enc        30  roc_10
 5  macd_histogram       18  noise_score          31  vol_regime
 6  bollinger_pct_b      19  hour_sin             32  hi52_distance
 7  stochastic_k         20  hour_cos             33  gap_signal
 8  volume_ratio         21  dow_sin              34  ema_cross
 9  ma_signal            22  dow_cos              35  sentiment_delta
10  fundamentals_score   23  ret_1h               36  source_diversity
11  beta                 24  ret_4h
12  news_sentiment       25  atr_norm
13  momentum_score       26  spread_norm
```

---

## Screenshots

### Prediction Dashboard (`AAPL` Live Run)
![Prediction Dashboard](docs/screenshots/dashboard-prediction.png)

### Confidence Fusion Index, Technicals & Signal Intelligence
![Intelligence Tab](docs/screenshots/dashboard-intelligence.png)

### Geopolitical Risk Map, Macro Overlay & Granger Causality
![Geopolitical Tab](docs/screenshots/dashboard-geopolitical.png)

### Live Markets Watchlist & Benchmark Indices
![Live Markets](docs/screenshots/markets.png)

### Sector Intelligence (`6` Tracked Sectors)
![Sector Intelligence](docs/screenshots/sectors.png)

### Deep Analytics (`SHAP TreeExplainer` & Granger Summary)
![Deep Analytics](docs/screenshots/analytics.png)

---

## Local Working Setup

### Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Python | >= 3.10 | Verified locally on Python `3.13.14` |
| Node.js | >= 18.x | Verified with Express backend & Vite 5 |
| npm | >= 9.x | — |
| MongoDB | >= 6.x | **Optional** — backend runs cleanly in no-DB mode if MongoDB is stopped |

### 1. Clone the repository
```bash
git clone https://github.com/Xzen123/SSFC_Byteverse.git
cd SSFC_Byteverse
```

### 2. Start the ML Service (`:8000`)

**Windows PowerShell:**
```powershell
cd ml-service
python -m venv venv
.\venv\Scripts\pip.exe install -r requirements.txt
.\venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8000
```

**macOS / Linux:**
```bash
cd ml-service
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

> First startup downloads/caches `ProsusAI/finbert` from HuggingFace (when online, otherwise falls back to VADER + TextBlob) and loads all pre-trained v7 models from `ml-service/data/models/`.
> Expected startup log lines:
> ```text
> [MLModel] ✅ Loaded models from disk (RF: 3/3, LGB: 3/3, Calibrators: 3/3)
> [Startup] ML models loaded from disk
> [Sentiment] ✅ FinBERT loaded via huggingface.co
> ```
> Interactive docs: `http://localhost:8000/docs`

### 3. Start the Express Backend (`:3001`)

```powershell
cd backend
npm install
copy .env.example .env   # macOS/Linux: cp .env.example .env
```

Recommended `backend/.env` for local development (using `127.0.0.1` avoids Windows IPv6 `::1` connection refused issues against Uvicorn):
```env
PORT=3001
FRONTEND_URL=http://localhost:5173
MONGO_URI=mongodb://localhost:27017/gvc
ML_SERVICE_URL=http://127.0.0.1:8000
NODE_ENV=development
```

Start the server:
```powershell
npm start
# Expected console output (with or without local MongoDB running):
# ⚠️  MongoDB connection failed — running without database: ... (if mongod is not running)
# 🚀 SSFC Backend running at http://localhost:3001 (no DB)
```

### 4. Start the Frontend (`:5173`)

```powershell
cd frontend
npm install
npm run dev -- --port 5173 --strictPort
```

> Open `http://localhost:5173/`.
> `frontend/vite.config.js` proxies `/api` -> `http://localhost:3001` and `/ws` -> `ws://localhost:8000`, so creating `frontend/.env.local` is optional for local runs.

---

## Verified Local Results & Expected Behavior

### 1. Model Training & Calibration (`v7`, 38-Ticker Universe)

Training (`ml_model.py:train_models`) uses `2y` hourly OHLCV (`1y` fallback) across **38 tickers** (US Large Cap, NSE India `.NS`, Global ETFs) with a **per-ticker chronological 80/20 split** and a 24-bar embargo across **36 engineered features**:

| Horizon | Out-of-Sample Split (`25,762` rows) | Raw Ensemble Acc (`50:25:25 XGB:RF:LGB`) | Calibrated Acc (Isotonic) | Calibrated Log-Loss |
|---------|---------------------------------------|------------------------------------------|---------------------------|---------------------|
| **1h**  | DOWN `7,230` · STABLE `11,586` · UP `6,946` | `43.389%` (`log-loss 1.0522`) | **`49.282%`** | `0.9931` |
| **4h**  | DOWN `8,427` · STABLE `9,389` · UP `7,946` | `41.876%` (`log-loss 1.0568`) | **`43.917%`** | `1.0425` |
| **24h** | DOWN `8,670` · STABLE `8,859` · UP `8,233` | `39.671%` (`log-loss 1.0753`) | **`40.404%`** | `1.0661` |

*Total dataset extracted: `102,079` training samples × `36` features | `25,762` out-of-sample test samples × `36` features across `38/38` tickers.*

---

### 2. Expected API Endpoints & Live Responses

#### `GET /predict/model-status` (`:8000`) / `GET /api/predict/model-status` (`:3001`)
```json
{
  "model_trained": true,
  "model_type": "xgb_rf_lgb_v7_calibrated",
  "features": 36,
  "timeframes": ["1h", "4h", "24h"],
  "training_version": "v7",
  "lgb_models_loaded": 3,
  "calibrators_loaded": 3,
  "status": "ready",
  "trained_tickers": 38
}
```

#### `POST /api/predict` (`{"ticker": "AAPL"}`)
Expected response fields & live behavior observed for `AAPL` and NSE tickers (`RELIANCE.NS`):
- **Ingested News & Social Posts**: Concurrent fetch across GDELT, Google News RSS, Yahoo Finance, SeekingAlpha Alt-News, StockTwits, and Reddit (`AAPL` example run: `30` Google News + `10` Yahoo + `8` Alt-News = `47` deduplicated posts; GDELT `429` skipped gracefully without failing).
- **Predictions (`1h`, `4h`, `24h`)**: Returns `direction` (`UP` / `STABLE` / `DOWN`), `confidence`, `score`, `price_change_pct`, `monte_carlo_range` (`p10`, `p50`, `p90`), `prob_up` / `prob_stable` / `prob_down`, `model_used` (`"xgboost_lgb_ensemble"`), and `ensemble_method` (`"xgb60_lgb40"`).
- **SHAP Explainability**: `shap.method = "shap_treexplainer"` with `shap_values`, `top_positive_features`, `top_negative_features`, and rolling `temporal` snapshots per horizon.
- **Granger Causality**: Runs `granger_v3_ty` (when `>= 7` common hourly bars overlap) with `causality_score`, `lag_hours`, `p_value`, `te_score` (Transfer Entropy), `dtw_similarity`, `consistency_score`, `causality_ci_low` / `causality_ci_high`, `ty_p_value`, `reverse_causality_flag`, `heatmap_matrix`, and `rolling_7d_score`; cleanly falls back to `correlation_fallback_v3` when overlap `< 7` points (e.g., NSE timezone windows).
- **Risk & CFI**: `risk_level` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`), `confidence_fusion_index` (`cfi_score` `0–100`, `grade`, `7` component inputs, bonuses & penalties), `macro_overlay` (`4/4` live signals: `VIX`, `SPY`, `DXY`, `10Y`), `bot_detection`, and `3` `historical_matches`.

#### `GET /api/predict/sectors` (`:3001`) / `GET /predict/sectors` (`:8000`)
Returns HTTP `200` with `6` live sector outlooks derived from current news feeds:
- `Defense Stocks` (`LMT, RTX, NOC`)
- `Oil / Energy` (`XOM, CVX, COP`)
- `Gold (XAU)` (`GLD, GOLD`)
- `Crypto (BTC)` (`BTC-USD, COIN`)
- `S&P 500` (`SPY, VOO`)
- `USD/JPY` (`JPY=X`)

#### `POST /api/whatif` (`{"scenario": "Fed raises rates 50bps"}`)
Returns HTTP `200` with scenario NLP sentiment, risk tier, and directional sector impacts (`+0.1%` / `0.0%` / `-2.1%` formatting cleanly with no `+-0.0%` artifacts):
- Verified on `"Fed raises rates 50bps"`: `Defense Stocks` (`+0.1%` 1h / `+0.3%` 24h `UP`), `Gold (XAU)` (`+0.2%` / `+1.2%` `UP`), `Oil / Energy` (`-0.1%` / `-0.3%` `DOWN`), `Crypto (BTC)` (`-0.1%` / `-0.3%` `DOWN`), `S&P 500` (`-0.2%` / `-1.2%` `DOWN`), `USD/JPY` (`-0.4%` / `-2.1%` `DOWN`).

#### `GET /api/posts/:ticker` & `GET /api/stock?sym=...`
- `GET /api/posts/AAPL` -> HTTP `200`, concurrent multi-source articles (`Google News` + `Yahoo Finance` + `GDELT`) with sentiment & authority tags even when GDELT returns `429`.
- `GET /api/stock?sym=^GSPC&period=5d&interval=1h` & `GET /api/stock/batch?syms=AAPL,MSFT,...` -> HTTP `200` live `yfinance` quotes and hourly OHLCV series.

---

### 3. Expected UI Behavior (`http://localhost:5173`)

| Route | Expected Elements & Behavior |
|-------|------------------------------|
| `/login` · `/signup` | Local demo session storage (`ssfc_auth_user_v1`) signs straight into `/` without requiring MongoDB; password toggle & validation alerts included. |
| `/` (**Dashboard**) | Ticker search (`AAPL`, `RELIANCE.NS`, etc.), live price & risk badge, OHLCV Bollinger Band / `RSI(14)` chart, `1H`/`4H`/`24H` cards with Monte Carlo ranges & collapsible signal breakdown, plus **Overview** (Sector Outlook + What-If Simulator), **Intelligence** (CFI + Alerts + Technical Indicators + Scored Posts/Reasoning/Anomalies), **Geopolitical** (Risk Map + Macro Overlay + Granger Causality), and **Advanced** (HFT Bot Detector + Historical Setup Matches). |
| `/markets` | 6 benchmark indices (`S&P 500`, `NASDAQ`, `DOW`, `VIX`, `10Y Bond`, `DXY`) + 12-ticker live watchlist with inline SVG sparklines, Advancing/Declining counters, and non-destructive Refresh merges. |
| `/sectors` | 6 live sectors with `1h` / `4h` / `24h` projected shifts, confidence percentages, and risk tiers. |
| `/analytics` | Interactive `1h` / `4h` / `24h` **SHAP Feature Importance** chart, **Granger Causality Summary** (`Score`, `Lag`, `P-Value`, causal posts), and **Model & Pipeline Internals** (`xgboost_lgb_ensemble`, `36 dimensions (v7)`, CFI score). |
| `/about` | Full **L1–L9** pipeline documentation and data source overview. |

---

## Cloud Hosting (Zero OOM / Free Tier Ready)

Previous cloud deployments hit **512 MB free-tier OOM crashes** because local `ProsusAI/finbert` PyTorch weights (`+689 MB`, driving total RSS to **`1,035.7 MB`**) and large RandomForest pickles (`~110 MB` on disk across 3 files) loaded eagerly alongside the ensemble.

The repository now auto-switches to **Low-Memory Cloud Mode** (`LOW_MEMORY_MODE=true` or auto-detected on Render / Railway / Fly / Koyeb / `<= 768 MB` containers), keeping **peak RSS at `381.1 MB`** (`Startup: 345.3 MB`, `/predict` + `/sectors` + `/whatif`: `380.4 MB` / peak `381.1 MB` measured cleanly in testing):
- **ML Ensemble**: Runs calibrated `XGBoost + LightGBM + IsotonicRegression` (`xgb_lgb_v7_calibrated`, skipping heavy `*_rf.pkl` files).
- **SHAP Attribution**: Uses native XGBoost C++ TreeSHAP (`pred_contribs=True` -> `xgb_native_treeshap`) without loading `shap` / `numba` / `llvmlite`.
- **NLP Sentiment**: Uses lightweight `Enhanced VADER + TextBlob + Financial Lexicon` (`0 MB` torch overhead), or calls FinBERT remotely via Hugging Face Router Inference API when optional `HF_TOKEN` is set.
- **Container Thread Caps**: Automatically pins `OMP_NUM_THREADS=1`, `OPENBLAS_NUM_THREADS=1`, `MKL_NUM_THREADS=1`, `NUMEXPR_NUM_THREADS=1`, and `LOKY_MAX_CPU_COUNT=1` so multi-core cloud hosts do not trigger thread-pool RAM bloat.

### Option 1: Render Free Tier (512 MB) + Vercel (Free)

1. **Deploy Backend & ML Service via Render Blueprint ([render.yaml](render.yaml)):**
   - Connects [ml-service/requirements-lite.txt](ml-service/requirements-lite.txt) (omits `torch`, `transformers`, `optimum`, and `shap`) with `LOW_MEMORY_MODE=true` and `PYTHON_VERSION=3.11.11` for `ssfc-ml-service`.
   - Configures `ssfc-backend` with `ALLOW_VERCEL_PREVIEWS=true` and reverse-proxy `trust proxy` support.
   - Because Render free-tier web services do not accept inbound private-network `hostport` traffic from other free services, set `ML_SERVICE_URL` on `ssfc-backend` to your deployed **public HTTPS URL** (e.g., `https://ssfc-ml-service.onrender.com` or your Hugging Face Space URL).
   - Set `FRONTEND_URL` on `ssfc-backend` to your Vercel URL (e.g., `https://your-app.vercel.app`). `MONGO_URI` is optional (backend falls back cleanly to no-DB mode if omitted).
   - *(Optional)* Add `HF_TOKEN` on `ssfc-ml-service` for remote FinBERT inference with `0 MB` local RAM.

2. **Deploy Frontend to Vercel:**
   - Root Directory: `frontend`
   - Framework Preset: `Vite` · Build Command: `npm run build` · Output Directory: `dist`
   - Env Var: `VITE_API_URL = https://ssfc-backend.onrender.com/api` (also works cleanly if `/api` is omitted)
   - [frontend/vercel.json](frontend/vercel.json) rewrites all client routes (`/markets`, `/sectors`, `/analytics`, etc.) to `/index.html` cleanly.

### Option 2: Hugging Face Spaces Docker (16 GB Free RAM — Full PyTorch FinBERT + 3-Model Ensemble)

If you want local PyTorch FinBERT + `RandomForest` + `shap.TreeExplainer` running in the cloud with generous headroom, deploy `ml-service/` to a **Docker Hugging Face Space (16 GB RAM free)**:
- Uses [ml-service/Dockerfile](ml-service/Dockerfile) (non-root UID `1000`, exposes port `7860`, installs full [ml-service/requirements.txt](ml-service/requirements.txt)).
- Point `ML_SERVICE_URL` in Render `ssfc-backend` to `https://<your-user>-<your-space>.hf.space`.

---

## Backend & ML API Reference

### Backend Endpoints (`:3001`)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/predict` | Run full 9-layer prediction & optional MongoDB save |
| `GET` | `/api/predict/sectors` | Live 6-sector outlook |
| `GET` | `/api/predict/history/:ticker` | Recent persisted predictions (returns empty list gracefully if DB is offline) |
| `GET` | `/api/predict/model-status` | Live ML service status & loaded ensemble metrics |
| `GET` | `/api/stock?sym=AAPL` | Single ticker / `^` index OHLCV (`period`, `interval`) |
| `GET` | `/api/stock/batch?syms=AAPL,MSFT` | Concurrent batch OHLCV & quote lookup |
| `GET` | `/api/posts/:ticker` | Multi-source scored authority/news feed |
| `POST` | `/api/whatif` | What-If scenario impact simulation |
| `GET` | `/api/search?q=apple` | Ticker & company search autocomplete |
| `GET` | `/health` | Backend health & DB status check |

### ML Service Endpoints (`:8000`)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/predict` | Core 9-layer prediction engine |
| `GET` | `/predict/sectors` | Cached / live sector outlook |
| `GET` | `/predict/model-status` | Model version, feature count, LGB & calibrator load counts |
| `POST` | `/predict/train` | Trigger background training |
| `POST` | `/predict/retrain` | Force retrain from scratch |
| `GET` | `/predict/retrain-status` | Poll background retrain state |
| `GET` | `/predict/trust-stats` | Per-source credibility statistics |
| `POST` | `/whatif` | What-If scenario simulation |
| `GET` | `/stock?sym=AAPL` | `yfinance` OHLCV + fundamentals |
| `GET` | `/posts/{ticker}` | Multi-source news sentiment & authority filter |
| `GET` | `/search?q=AAPL` | Ticker lookup |
| `WS` | `/ws/live/{ticker}` | Live WebSocket stream |
| `GET` | `/health` | ML service health check |
| `GET` | `/docs` | FastAPI Swagger UI |

---

## Confidence Fusion Index (CFI)

The CFI is a 7-signal weighted composite score (`0–100`) measuring prediction reliability:

```text
CFI = w1·NLP Strength
    + w2·Source Credibility
    + w3·Granger Causality
    + w4·Source Diversity
    + w5·Volume Confidence
    + w6·Signal Purity
    + w7·Agreement Rate
    + Consensus Bonus + Regime Bonus + Bayesian Prior
    − Bot Penalty − Conflict Penalty − Thin Data Penalty
```

| CFI Score | Grade | Reliability |
|-----------|-------|-------------|
| 88–100 | A+ | Very High |
| 72–87 | A | High |
| 56–71 | B | Moderate |
| 40–55 | C | Low |
| 24–39 | D | Very Low |
| 0–23 | F | Unreliable |

---

## Disclaimer

This project is for **educational and research purposes only**.
It does **not** constitute financial advice.
Past prediction accuracy does not guarantee future results.

---

## License

MIT License — free to use, modify, and distribute.
