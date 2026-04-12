/**
 * Stock Service — calls ML service /stock endpoint via yfinance
 * Uses ?sym= query param instead of path param to handle ^ index tickers
 * (^GSPC, ^VIX, ^DJI) without URL-encoding issues (%5E → 400 errors).
 */

const axios = require("axios");

const ML_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

async function getStockData(ticker, period = "5d", interval = "1h") {
  try {
    // Use ?sym= query param — avoids %5E encoding of ^GSPC, ^VIX etc.
    const resp = await axios.get(`${ML_URL}/stock`, {
      params:  { sym: ticker, period, interval },
      timeout: 20000,
    });
    return resp.data;
  } catch (err) {
    console.error(`[StockService] ML service error for ${ticker}:`, err.message);
    throw new Error(`Failed to fetch stock data for ${ticker}: ${err.message}`);
  }
}

module.exports = { getStockData };
