# GVC Intelligence Engine

> **Social Signal Financial Causality (SSFC) — 9-Layer Causal AI Platform**

A full-stack AI stock prediction system that fuses real-time social signals, NLP sentiment, Granger causality, HFT bot detection, and XGBoost ensemble ML to generate **1h / 4h / 24h directional predictions** with explainability.

---

## Live Demo

| Service | URL |
|---------|-----|
| Frontend | `https://gvc.vercel.app` |
| Backend API | `https://gvc-backend.onrender.com` |
| ML Service | `https://gvc-ml.onrender.com/docs` |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                  React / Vite Frontend                       │
│   Dashboard · Markets · Analytics · Sectors · What-If       │
└───────────────────┬─────────────────────────────────────────┘
                    │ REST / WebSocket
┌───────────────────▼─────────────────────────────────────────┐
│              Node.js / Express Backend                       │
│   Auth · Rate Limiting · Proxy · MongoDB persistence         │
└───────────────────┬─────────────────────────────────────────┘
                    │ HTTP
┌───────────────────▼─────────────────────────────────────────┐
│              Python FastAPI ML Service                       │
│   9-Layer prediction pipeline (see below)                    │  (this layer is deployed but facing ram limit error on free tier on render.clone and install for better use)
└─────────────────────────────────────────────────────────────┘
```

---

## 9-Layer Prediction Pipeline

| Layer | Name | What it does |
|-------|------|--------------|
| **L1** | Data Ingestion | GDELT · Google News · X/Twitter · StockTwits · Reddit · Yahoo Finance |
| **L2** | NLP Intelligence | FinBERT + VADER + Lexicon · Ultimatum Detector · Entity Extractor · Sarcasm dampening |
| **L3** | Trust & Credibility | TrustTracker (Granger-correlation per source) · Authority Filter (CEOs, regulators) |
| **L4** | Granger Causality | Toda-Yamamoto Wald test · Transfer Entropy · DTW alignment · multi-lag consistency · bootstrap 95% CI |
| **L5** | ML Ensemble | XGBoost (50%) + RandomForest (25%) + LightGBM (25%) · Isotonic calibration · 36-feature vector · ATR-dynamic thresholds |
| **L5b** | Entity Graph | Cross-asset correlation propagation · Sector sentiment spillover · NetworkX entity intelligence |
| **L6** | HFT Bot Detection | Volume spike analysis · Price velocity · Wash trade detection · Burst clustering · Coordination scoring |
| **L7** | Explainability | SHAP TreeExplainer · Temporal SHAP rolling history · Feature interaction effects · Attention highlights |
| **L8** | Confidence Fusion Index | 7-signal weighted CFI · Bayesian prior from TrustTracker · Regime bonus · Consensus bonus · Penalty model |
| **L9** | Live Feed | WebSocket streaming · Sector predictions · Macro overlay · Regime detection (HMM) |

---

## 🧪 36-Feature ML Vector (v7)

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

## 🗂️ Project Structure

```
GVC/
├── frontend/                  # React + Vite + Tailwind
│   ├── src/
│   │   ├── components/        # 15 UI components
│   │   │   ├── PredictionCards.jsx
│   │   │   ├── ConfidenceFusionIndex.jsx
│   │   │   ├── StockChart.jsx
│   │   │   ├── GeoHeatmap.jsx
│   │   │   ├── CausalityReport.jsx
│   │   │   ├── BotDetectorPanel.jsx
│   │   │   ├── MacroRegime.jsx
│   │   │   ├── WhatIfSimulator.jsx
│   │   │   ├── SectorPredictions.jsx
│   │   │   ├── PostsFeed.jsx
│   │   │   ├── TechnicalIndicators.jsx
│   │   │   ├── AlertSystem.jsx
│   │   │   ├── BacktestingPanel.jsx
│   │   │   ├── SearchBar.jsx
│   │   │   └── RiskIndicator.jsx
│   │   ├── pages/             # 7 pages
│   │   │   ├── Dashboard.jsx
│   │   │   ├── MarketsPage.jsx
│   │   │   ├── AnalyticsPage.jsx
│   │   │   ├── SectorsPage.jsx
│   │   │   ├── AboutPage.jsx
│   │   │   ├── LoginPage.jsx
│   │   │   └── SignupPage.jsx
│   │   ├── context/
│   │   │   └── AuthContext.jsx
│   │   └── services/
│   │       └── api.js
│   └── index.html
│
├── backend/                   # Node.js + Express
│   ├── routes/                # stock · posts · predict · whatif · search
│   ├── services/              # stockService.js (yfinance proxy)
│   ├── middleware/            # errorHandler.js
│   └── server.js
│
├── ml-service/                # Python FastAPI
│   ├── routers/               # predict · stock · posts · whatif · search · ws_live
│   ├── services/              # 25 ML service modules
│   │   ├── prediction_engine.py       # Core 9-layer orchestrator
│   │   ├── ml_model.py               # XGBoost + RF + LGB ensemble (v7)
│   │   ├── granger_causality.py      # L4 causal engine (v3 + TY)
│   │   ├── sentiment.py              # FinBERT + VADER + emotion
│   │   ├── bot_detector.py           # HFT / manipulation detection
│   │   ├── entity_graph.py           # Cross-asset NetworkX graph
│   │   ├── regime_detector.py        # HMM market regime (hmmlearn)
│   │   ├── explainability.py         # SHAP + temporal attribution
│   │   ├── trust_tracker.py          # L3 Bayesian source credibility
│   │   ├── macro_tracker.py          # VIX · DXY · yield overlay
│   │   ├── authority_filter.py       # CEO / regulator filter
│   │   ├── ultimatum_detector.py     # If/Then geopolitical NLP
│   │   ├── entity_extractor.py       # Sector / country NLP
│   │   ├── technical_indicators.py   # RSI · MACD · BB · ADX · ATR
│   │   ├── stock_fetcher.py          # yfinance OHLCV + fundamentals
│   │   ├── google_news_fetcher.py    # Google News RSS
│   │   ├── reddit_fetcher.py         # Reddit PRAW
│   │   ├── stocktwits_fetcher.py     # StockTwits API
│   │   ├── yahoo_news_fetcher.py     # Yahoo Finance news
│   │   └── x_twitter_fetcher.py      # Alt-news aggregator
│   ├── data/
│   │   ├── authority_accounts.json   # CEO / regulator seed DB
│   │   └── models/                  # Saved .pkl model files
│   ├── main.py
│   └── requirements.txt
│
└── README.md
```

---

## 🛠️ Prerequisites

| Tool | Version |
|------|---------|
| Node.js | >= 18.x |
| Python | >= 3.10 |
| npm | >= 9.x |
| pip | >= 23.x |
| MongoDB | >= 6.x (local or Atlas) |

---

## 🚀 Local Development

### 1. Clone the repo
```bash
git clone https://github.com/YOUR_USERNAME/gvc.git
cd gvc
```

### 2. Start ML Service (Python FastAPI)
```bash
cd ml-service

# Create virtual environment
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # Mac/Linux

# Install dependencies
pip install -r requirements.txt

# Start the service
uvicorn main:app --reload --port 8000
```
> API docs: http://localhost:8000/docs

### 3. Start Backend (Node.js)
```bash
cd backend
npm install

# Set environment variables
cp .env.example .env
# Edit .env:
#   MONGO_URI=mongodb://localhost:27017/gvc
#   ML_SERVICE_URL=http://localhost:8000
#   PORT=3001

npm run dev
```
> API: http://localhost:3001

### 4. Start Frontend (React + Vite)
```bash
cd frontend
npm install

# Set environment variables
# Create .env.local:
#   VITE_API_URL=http://localhost:3001/api
#   VITE_ML_URL=http://localhost:8000

npm run dev
```
> App: http://localhost:5173

---

##  Free Deployment (No Credit Card)

| Service | Platform | Cost |
|---------|----------|------|
| Frontend | [Vercel](https://vercel.com) | Free forever |
| Backend | [Render](https://render.com) | Free 750 hrs/mo |
| ML Service | [Render](https://render.com) | Free 750 hrs/mo |
| Database | [MongoDB Atlas](https://mongodb.com/atlas) | Free 512MB |

### Deploy in 20 minutes:

**Frontend → Vercel:**
```
Framework:     Vite
Root Dir:      frontend
Build Command: npm run build
Output Dir:    dist

Env vars:
  VITE_API_URL = https://your-backend.onrender.com/api
  VITE_ML_URL  = https://your-ml.onrender.com
```

**Backend → Render:**
```
Root Dir:      backend
Build Command: npm install
Start Command: node server.js

Env vars:
  PORT           = 3001
  MONGO_URI      = mongodb+srv://...
  ML_SERVICE_URL = https://your-ml.onrender.com
  FRONTEND_URL   = https://your-app.vercel.app
```

**ML Service → Render:**
```
Root Dir:      ml-service
Build Command: pip install -r requirements.txt
Start Command: uvicorn main:app --host 0.0.0.0 --port 8000
```

> **Tip:** Add a free [UptimeRobot](https://uptimerobot.com) monitor pinging `/health` every 5 minutes to prevent Render free tier cold starts.

---

## 📡 API Reference

### Backend Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/predict` | Run full 9-layer prediction |
| `GET` | `/api/stock?sym=AAPL` | Fetch OHLCV data |
| `GET` | `/api/posts/:ticker` | Fetch scored authority posts |
| `GET` | `/api/predict/history/:ticker` | Prediction history |
| `POST` | `/api/whatif` | Run what-if scenario |
| `GET` | `/api/search?q=apple` | Ticker search |
| `GET` | `/health` | Service health check |

### ML Service Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/predict` | Full pipeline (L1–L9) |
| `GET` | `/predict/sectors` | Live sector predictions |
| `GET` | `/predict/model-status` | Model version + training status |
| `POST` | `/predict/train` | Trigger model training |
| `POST` | `/predict/retrain` | Force retrain from scratch |
| `GET` | `/predict/trust-stats` | Per-source trust statistics |
| `POST` | `/whatif` | What-if scenario simulation |
| `GET` | `/stock?sym=AAPL` | yfinance OHLCV |
| `WS` | `/ws/live/{ticker}` | WebSocket live feed |
| `GET` | `/docs` | Interactive Swagger UI |

---

##  Python Dependencies

```txt
fastapi uvicorn pydantic
numpy pandas yfinance
xgboost lightgbm scikit-learn joblib
statsmodels networkx
transformers torch           # FinBERT (optional, falls back to VADER)
hmmlearn                     # Regime detection (optional)
shap                         # Explainability (optional)
praw                         # Reddit
feedparser requests beautifulsoup4
```

---

##  Environment Variables

### Backend `.env`
```env
PORT=3001
MONGO_URI=mongodb://localhost:27017/gvc
ML_SERVICE_URL=http://localhost:8000
FRONTEND_URL=http://localhost:5173
```

### Frontend `.env.local`
```env
VITE_API_URL=http://localhost:3001/api
VITE_ML_URL=http://localhost:8000
```

---

##Confidence Fusion Index (CFI)

The CFI is a 7-signal weighted composite score (0–100) that measures prediction reliability:

```
CFI = w1·NLP Strength
    + w2·Source Credibility
    + w3·Granger Causality
    + w4·Source Diversity
    + w5·Volume Confidence
    + w6·Signal Purity
    + w7·Agreement Rate
    + Consensus Bonus (all 3 timeframes agree)
    + Regime Bonus (trending market)
    + Bayesian Prior (TrustTracker)
    − Bot Penalty
    − Conflict Penalty
    − Thin Data Penalty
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

## 🗄️ Data Sources

| Source | Type | API Key Required |
|--------|------|-----------------|
| yfinance | Stock OHLCV + Fundamentals | ❌ No |
| GDELT | Global news events | ❌ No |
| Google News RSS | News articles | ❌ No |
| Yahoo Finance | Financial news | ❌ No |
| StockTwits | Social sentiment | ❌ No |
| Reddit | Community posts | ❌ No (PRAW public) |
| Finviz / SeekingAlpha | Alt-news aggregator | ❌ No |

---

## Model Training

The ML ensemble trains on **38 tickers** across US, NSE, and global markets:

```
US Large Cap:   AAPL, NVDA, MSFT, TSLA, AMZN, GOOGL, META, AMD, PLTR...
NSE India:      RELIANCE.NS, TCS.NS, INFY.NS, HDFCBANK.NS, ICICIBANK.NS...
Global ETFs:    EWJ, EWZ, FXI, EFA
```

Training uses **chronological 80/20 split** (no data leakage) with ATR-calibrated per-stock thresholds.

Trigger training via API:
```bash
curl -X POST https://your-ml.onrender.com/predict/train
```

---

## Disclaimer

This project is for **educational and research purposes only**.  
It does **not** constitute financial advice.  
Past prediction accuracy does not guarantee future results.  
Always conduct your own due diligence before making investment decisions.

---

## License

MIT License — free to use, modify, and distribute.

---

<div align="center">
  <strong>GVC Intelligence Engine v4.0</strong><br/>
  Built with ❤️ using FastAPI · XGBoost · React · Granger Causality
</div>
