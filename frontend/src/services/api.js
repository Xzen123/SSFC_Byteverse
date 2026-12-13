/**
 * Axios API service layer — unified through Express /api proxy
 */

import axios from "axios";

const rawApiBase = (import.meta.env.VITE_API_URL || "/api").trim().replace(/\/+$/, "");
const API_BASE =
  rawApiBase === "/api" || rawApiBase.endsWith("/api") ? rawApiBase : `${rawApiBase}/api`;

const api = axios.create({
  baseURL: API_BASE,
  timeout: 90000,
  headers: { "Content-Type": "application/json" },
});

const normalize = (err) => {
  if (axios.isCancel(err)) {
    return Promise.reject(err);
  }
  const msg =
    err.response?.data?.detail ||
    err.response?.data?.error ||
    err.message ||
    "API error";
  return Promise.reject(new Error(msg));
};

api.interceptors.response.use((res) => res.data, normalize);

/** Fetch stock OHLCV data for a ticker via query param (index-safe for ^ symbols). */
export async function fetchStockData(ticker, period = "5d", interval = "1h") {
  return api.get("/stock", { params: { sym: ticker, period, interval } });
}

/** Search tickers by query string with optional AbortSignal. */
export async function searchTicker(query, limit = 10, signal) {
  return api.get("/search", { params: { q: query, limit }, signal });
}

/** Fetch authority posts for a ticker. */
export async function fetchPosts(ticker, max = 20) {
  return api.get(`/posts/${encodeURIComponent(ticker)}`, { params: { max } });
}

/** Run full SSFC 9-layer prediction pipeline for a ticker. */
export async function runPrediction(ticker) {
  return api.post("/predict", { ticker });
}

/** Fetch prediction history for a ticker. */
export async function fetchHistory(ticker) {
  return api.get(`/predict/history/${encodeURIComponent(ticker)}`);
}

// Client-side deduplication & short TTL cache for sector predictions
let _sectorCache = { data: null, expiresAt: 0 };
let _sectorInFlight = null;

/** Fetch 24h sector predictions (deduplicated + 60s client cache). */
export async function fetchSectorPredictions(force = false) {
  const now = Date.now();
  if (!force && _sectorCache.data && now < _sectorCache.expiresAt) {
    return _sectorCache.data;
  }
  if (!force && _sectorInFlight) {
    return _sectorInFlight;
  }

  _sectorInFlight = api
    .get("/predict/sectors")
    .then((data) => {
      _sectorCache = { data, expiresAt: Date.now() + 60_000 };
      return data;
    })
    .finally(() => {
      _sectorInFlight = null;
    });

  return _sectorInFlight;
}

/** Alias used by SectorsPage. */
export const fetchSectors = fetchSectorPredictions;

/** Run What-If simulation. */
export async function runWhatIf(scenario, ticker = "") {
  return api.post("/whatif", { scenario, ticker });
}

/** Fetch ML model status. */
export async function fetchModelStatus() {
  return api.get("/predict/model-status");
}

/** Fetch live stock quote (price + change). */
export async function fetchQuote(ticker) {
  return api.get("/stock", { params: { sym: ticker, period: "2d", interval: "1h" } });
}

/** Fetch multiple quotes via batch endpoint with per-ticker fallback. */
export async function fetchQuotes(tickers) {
  if (!tickers || tickers.length === 0) return [];
  try {
    const res = await api.get("/stock/batch", {
      params: { syms: tickers.join(","), period: "2d", interval: "1h" },
    });
    const quotes = res?.quotes || {};
    return tickers
      .filter((t) => quotes[t])
      .map((t) => ({ ticker: t, data: quotes[t] }));
  } catch {
    const results = await Promise.allSettled(
      tickers.map((t) => fetchQuote(t).then((d) => ({ ticker: t, data: d })))
    );
    return results
      .filter((r) => r.status === "fulfilled")
      .map((r) => r.value);
  }
}

/** System health check — returns { ml_online, finbert_ok, granger_ok, hft_ok, ... }. */
export async function fetchSystemStatus() {
  try {
    const status = await api.get("/predict/model-status");
    const online = status?.ml_online !== false && status?.status !== "unavailable";
    return {
      ml_online: online,
      finbert_ok: online && status?.sentiment_model !== "none",
      granger_ok: online,
      hft_ok: online,
      model_version: status?.model_version || "v7",
      trained_tickers: status?.trained_tickers || 0,
      model_trained: Boolean(status?.model_trained),
    };
  } catch {
    return {
      ml_online: false,
      finbert_ok: false,
      granger_ok: false,
      hft_ok: false,
      model_version: "v7",
      trained_tickers: 0,
      model_trained: false,
    };
  }
}

/** Fetch live market indices (S&P 500, NASDAQ, DOW, VIX, 10Y Bond, DXY). */
export async function fetchMarketIndices() {
  const INDEX_MAP = [
    { label: "S&P 500",  ticker: "^GSPC" },
    { label: "NASDAQ",   ticker: "^IXIC" },
    { label: "DOW",      ticker: "^DJI" },
    { label: "VIX",      ticker: "^VIX" },
    { label: "10Y Bond", ticker: "^TNX" },
    { label: "DXY",      ticker: "DX-Y.NYB" },
  ];

  const list = await fetchQuotes(INDEX_MAP.map((m) => m.ticker));
  const byTicker = new Map(list.map((entry) => [entry.ticker, entry.data]));

  return INDEX_MAP.map(({ label, ticker }) => {
    const d = byTicker.get(ticker);
    if (!d) {
      return {
        label,
        ticker,
        value: null,
        change: null,
        change_pct: null,
        error: true,
      };
    }
    return {
      label,
      ticker,
      value: d.current_price,
      change: d.change,
      change_pct: d.change_pct,
      raw: d,
    };
  });
}

export default api;
