/**
 * ML Service proxy — SSFC Enhanced
 * Calls Python FastAPI endpoints for prediction, sectors, and what-if
 */

const axios = require("axios");

const ML_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

const mlClient = axios.create({
  baseURL: ML_URL,
  timeout: 90000,
  headers: { "Content-Type": "application/json" },
});

async function getPrediction({ ticker, posts = null, price_history = null }) {
  try {
    const payload = { ticker };
    if (posts) payload.posts = posts;
    if (price_history) payload.price_history = price_history;

    const resp = await mlClient.post("/predict", payload);
    return resp.data;
  } catch (err) {
    console.error(`[MLService] Prediction error for ${ticker}:`, err.message);
    if (err.response) {
      throw new Error(err.response.data?.detail || "ML service error");
    }
    throw new Error(`ML service unreachable: ${err.message}`);
  }
}

async function getSectorPredictions() {
  try {
    const resp = await mlClient.get("/predict/sectors");
    return resp.data;
  } catch (err) {
    console.error("[MLService] Sector predictions error:", err.message);
    throw new Error("Could not fetch sector predictions");
  }
}

async function runWhatIf({ scenario, ticker = "" }) {
  try {
    const resp = await mlClient.post("/whatif", { scenario, ticker });
    return resp.data;
  } catch (err) {
    console.error("[MLService] What-if simulation error:", err.message);
    if (err.response) {
      throw new Error(err.response.data?.detail || "What-if simulation failed");
    }
    throw new Error(`ML service unreachable: ${err.message}`);
  }
}

async function getModelStatus() {
  try {
    const resp = await mlClient.get("/predict/model-status");
    return resp.data;
  } catch (err) {
    return { model_trained: false, status: "unavailable" };
  }
}

module.exports = { getPrediction, getSectorPredictions, runWhatIf, getModelStatus };
