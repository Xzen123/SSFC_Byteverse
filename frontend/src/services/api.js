/**
 * Axios API service layer — wraps all backend API calls
 */

import axios from "axios";

const ML_BASE  = import.meta.env.VITE_ML_URL  || "http://localhost:8000";
const API_BASE = import.meta.env.VITE_API_URL || "/api";

// ML service direct client (for endpoints not proxied via Express)
const mlApi = axios.create({
  baseURL: ML_BASE,
  timeout: 90000,
  headers: { "Content-Type": "application/json" },
});

const api = axios.create({
  baseURL: API_BASE,
  timeout: 90000,
  headers: { "Content-Type": "application/json" },
});

// Response interceptor — normalize errors
const normalize = (err) => {
  const msg =
    err.response?.data?.detail ||
    err.response?.data?.error  ||
    err.message                ||
    "API error";
  return Promise.reject(new Error(msg));
};

api.interceptors.response.use((res) => res.data, normalize);
mlApi.interceptors.response.use((res) => res.data, normalize);

/** Fetch stock OHLCV data for a ticker.
 *  Uses ?sym= query param (not path param) to avoid %5E encoding of ^ index tickers.
 */
export async function fetchStockData(ticker, period = "5d", interval = "1h") {
  return api.get("/stock", { params: { sym: ticker, period, interval } });
}

/** Search tickers by query string */
export async function searchTicker(query, limit = 10) {
  return mlApi.get("/search", { params: { q: query, limit } });
}

/** Fetch authority posts for a ticker */
export async function fetchPosts(ticker, max = 20) {
  return api.get(`/posts/${ticker}`, { params: { max } });
}

/** Run full SSFC prediction pipeline for a ticker */
export async function runPrediction(ticker) {
  return api.post("/predict", { ticker });
}

/** Fetch prediction history for a ticker */
export async function fetchHistory(ticker) {
  return api.get(`/predict/history/${ticker}`);
}

/** Fetch 24h sector predictions table */
export async function fetchSectorPredictions() {
  return mlApi.get("/predict/sectors");
}

/** Alias used by SectorsPage */
export const fetchSectors = fetchSectorPredictions;

/** Run What-If simulation */
export async function runWhatIf(scenario, ticker = "") {
  return mlApi.post("/whatif", { scenario, ticker });
}

/** Fetch ML model status */
export async function fetchModelStatus() {
  return mlApi.get("/predict/model-status");
}

/** Fetch live stock quote (price + change in 1 call) — uses ML yfinance */
export async function fetchQuote(ticker) {
  // Use query param ?sym= instead of path param to avoid %5E encoding of ^ index tickers
  return mlApi.get("/stock", { params: { sym: ticker, period: "2d", interval: "1h" } });
}

/** Fetch multiple quotes in parallel — used by MarketsPage watchlist */
export async function fetchQuotes(tickers) {
  const results = await Promise.allSettled(
    tickers.map((t) => fetchQuote(t).then((d) => ({ ticker: t, data: d })))
  );
  return results
    .filter((r) => r.status === "fulfilled")
    .map((r) => r.value);
}

/** System health check — returns { ml_online, finbert_ok, granger_ok, hft_ok } */
export async function fetchSystemStatus() {
  try {
    const status = await mlApi.get("/predict/model-status");
    return {
      ml_online:  true,
      finbert_ok: status?.sentiment_model !== "none",
      granger_ok: true,
      hft_ok:     true,
      model_version: status?.model_version || "v6",
      trained_tickers: status?.trained_tickers || 0,
    };
  } catch {
    return { ml_online: false, finbert_ok: false, granger_ok: false, hft_ok: false };
  }
}

/** Fetch live market indices (S&P500, NASDAQ, DOW, VIX, bonds) via ML yfinance */
export async function fetchMarketIndices() {
  const INDEX_MAP = [
    { label: "S&P 500",  ticker: "^GSPC" },
    { label: "NASDAQ",   ticker: "^IXIC" },
    { label: "DOW",      ticker: "^DJI"  },
    { label: "VIX",      ticker: "^VIX"  },
    { label: "10Y Bond", ticker: "^TNX"  },
    { label: "DXY",      ticker: "DX-Y.NYB" },
  ];

  const results = await Promise.allSettled(
    INDEX_MAP.map(({ label, ticker }) =>
      fetchQuote(ticker).then((d) => ({
        label,
        ticker,
        value: d.current_price,
        change: d.change,
        change_pct: d.change_pct,
        raw: d,
      }))
    )
  );

  return results.map((r, i) => {
    if (r.status === "fulfilled") return r.value;
    return {
      label:      INDEX_MAP[i].label,
      ticker:     INDEX_MAP[i].ticker,
      value:      null,
      change:     null,
      change_pct: null,
      error:      true,
    };
  });
}
