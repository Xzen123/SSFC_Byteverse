/**
 * ML Service proxy — calls Python FastAPI /predict
 */

const axios = require("axios");

const ML_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

async function getPrediction({ ticker, posts = null, price_history = null }) {
  try {
    const payload = { ticker };
    if (posts) payload.posts = posts;
    if (price_history) payload.price_history = price_history;

    const resp = await axios.post(`${ML_URL}/predict`, payload, {
      timeout: 45000,
      headers: { "Content-Type": "application/json" },
    });
    return resp.data;
  } catch (err) {
    console.error(`[MLService] Prediction error for ${ticker}:`, err.message);
    if (err.response) {
      throw new Error(err.response.data?.detail || "ML service error");
    }
    throw new Error(`ML service unreachable: ${err.message}`);
  }
}

module.exports = { getPrediction };
