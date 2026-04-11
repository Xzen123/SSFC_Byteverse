/**
 * Axios API service layer — wraps all backend API calls
 */

import axios from "axios";

const api = axios.create({
  baseURL: "/api",
  timeout: 60000,
  headers: { "Content-Type": "application/json" },
});

// Response interceptor — normalize errors
api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const msg = err.response?.data?.error || err.message || "API error";
    return Promise.reject(new Error(msg));
  }
);

/**
 * Fetch stock OHLCV data for a ticker
 * @param {string} ticker
 * @param {string} period - "1d" | "5d" | "1mo"
 * @param {string} interval - "1m" | "5m" | "1h" | "1d"
 */
export async function fetchStockData(ticker, period = "5d", interval = "1h") {
  return api.get(`/stock/${ticker}`, { params: { period, interval } });
}

/**
 * Fetch authority posts for a ticker
 * @param {string} ticker
 * @param {number} max - max number of posts
 */
export async function fetchPosts(ticker, max = 20) {
  return api.get(`/posts/${ticker}`, { params: { max } });
}

/**
 * Run full prediction pipeline for a ticker
 * @param {string} ticker
 */
export async function runPrediction(ticker) {
  return api.post("/predict", { ticker });
}

/**
 * Fetch prediction history for a ticker
 * @param {string} ticker
 */
export async function fetchHistory(ticker) {
  return api.get(`/predict/history/${ticker}`);
}
