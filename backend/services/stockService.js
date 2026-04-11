/**
 * Stock Service — calls ML service /stock/:ticker
 */

const axios = require("axios");

const ML_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

async function getStockData(ticker, period = "5d", interval = "1h") {
  try {
    const resp = await axios.get(`${ML_URL}/stock/${ticker}`, {
      params: { period, interval },
      timeout: 20000,
    });
    return resp.data;
  } catch (err) {
    console.error(`[StockService] ML service error for ${ticker}:`, err.message);
    throw new Error(`Failed to fetch stock data for ${ticker}: ${err.message}`);
  }
}

module.exports = { getStockData };
