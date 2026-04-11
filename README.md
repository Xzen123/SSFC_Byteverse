# Authority-Based Stock Predictor

AI-powered stock movement predictor using **only verified authority posts** (CEOs, government officials, regulators) combined with live technical analysis.

---

## 🏗️ Architecture

```
Frontend (React + Tailwind)  →  Backend (Node.js)  →  ML Service (Python FastAPI)
                                      ↓                       ↓
                                   MongoDB               yfinance + GDELT
```

---

## 📋 Prerequisites

| Tool | Version |
|---|---|
| Node.js | >= 18.x |
| Python | >= 3.10 |
| MongoDB | >= 6.x (local or Atlas) |

---

## ⚡ Quick Start

### 1. Clone / open the project
```bash
cd GVE
```

### 2. Start the ML Service (Python FastAPI)
```bash
cd ml-service

# Create virtual environment
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # Mac/Linux

# Install dependencies
pip install -r requirements.txt

# Download TextBlob corpora
python -m textblob.download_corpora

# Start the service
uvicorn main:app --reload --port 8000
```
> FastAPI docs: http://localhost:8000/docs

---

### 3. Start the Backend (Node.js + Express)
```bash
cd backend

# Install dependencies
npm install

# Copy env file
cp .env.example .env
# Edit .env if needed (MongoDB URI, ports)

# Start
npm run dev
```
> API: http://localhost:3001

---

### 4. Start the Frontend (React + Vite)
```bash
cd frontend

# Install dependencies
npm install

# Start dev server
npm run dev
```
> App: http://localhost:5173

---

## 🌐 API Reference

### Backend Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/stock/:ticker` | Fetch OHLCV stock data |
| GET | `/api/posts/:ticker` | Fetch + score authority posts |
| POST | `/api/predict` | Run full AI prediction |
| GET | `/api/predict/history/:ticker` | Fetch prediction history |

### ML Service Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/stock/{ticker}` | yfinance data |
| GET | `/posts/{ticker}` | GDELT + authority filter |
| POST | `/predict` | Full prediction pipeline |

---

## 🧠 Prediction Formula

```
score = Σ (sentiment × credibility × time_decay) × w_sentiment
       + technical_momentum × w_technical
       + volume_signal × w_volume
```

**Timeframe weights:**

| Timeframe | Sentiment | Technical | Volume |
|---|---|---|---|
| 1h | 55% | 35% | 10% |
| 4h | 40% | 45% | 15% |
| 24h | 25% | 60% | 15% |

**Direction thresholds:** `> 0.12 → UP`, `< -0.12 → DOWN`, `else → STABLE`

---

## 🔌 Free Data Sources

| Source | What it provides |
|---|---|
| [yfinance](https://github.com/ranaroussi/yfinance) | Stock OHLCV data (no API key) |
| [GDELT API](https://www.gdeltproject.org) | Global news feed (no API key) |
| VADER / TextBlob | Sentiment analysis (local, free) |

> All data sources are free and require no API keys.

---

## 📁 Project Structure

```
GVE/
├── frontend/               # React + Vite + Tailwind
│   └── src/
│       ├── components/     # UI components
│       ├── pages/          # Dashboard
│       └── services/       # Axios API wrappers
├── backend/                # Node.js + Express
│   ├── routes/             # API routes
│   ├── services/           # ML proxy services
│   └── models/             # Mongoose schemas
├── ml-service/             # Python FastAPI
│   ├── routers/            # FastAPI routers
│   ├── services/           # Core ML logic
│   └── data/               # Authority seed data
└── database/               # Schema docs
```

---

## ⚠️ Disclaimer

This tool is for educational and research purposes only. It is **not financial advice**.
