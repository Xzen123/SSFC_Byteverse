/**
 * ML Service proxy — SSFC Enhanced
 * Calls Python FastAPI endpoints for prediction, sectors, and what-if
 */

const axios = require("axios");
const { ML_URL } = require("./mlConfig");

const mlClient = axios.create({
  baseURL: ML_URL,
  timeout: 90000,
  headers: { "Content-Type": "application/json" },
});

function buildUpstreamError(err, fallbackMsg) {
  if (err.response) {
    const wrapped = new Error(err.response.data?.detail || err.response.data?.error || fallbackMsg);
    wrapped.statusCode = err.response.status;
    return wrapped;
  }
  const wrapped = new Error(`ML service unreachable: ${err.message}`);
  wrapped.statusCode = 502;
  return wrapped;
}

async function getPrediction({ ticker, posts = null, price_history = null }) {
  try {
    const payload = { ticker };
    if (posts) payload.posts = posts;
    if (price_history) payload.price_history = price_history;

    const resp = await mlClient.post("/predict", payload);
    return resp.data;
  } catch (err) {
    console.error(`[MLService] Prediction error for ${ticker}:`, err.message);
    throw buildUpstreamError(err, "ML service error");
  }
}

async function getSectorPredictions() {
  try {
    const resp = await mlClient.get("/predict/sectors");
    return resp.data;
  } catch (err) {
    console.error("[MLService] Sector predictions error:", err.message);
    throw buildUpstreamError(err, "Could not fetch sector predictions");
  }
}

async function runWhatIf({ scenario, ticker = "" }) {
  try {
    const resp = await mlClient.post("/whatif", { scenario, ticker });
    return resp.data;
  } catch (err) {
    console.error("[MLService] What-if simulation error:", err.message);
    throw buildUpstreamError(err, "What-if simulation failed");
  }
}

async function getModelStatus() {
  try {
    const resp = await mlClient.get("/predict/model-status");
    return { ml_online: true, ...resp.data };
  } catch (err) {
    return { ml_online: false, model_trained: false, status: "unavailable" };
  }
}

module.exports = { getPrediction, getSectorPredictions, runWhatIf, getModelStatus };
