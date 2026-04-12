/**
 * Backend Route — GET /api/stock/:ticker  or  GET /api/stock?sym=...
 * Fetches stock data from Python ML service (which uses yfinance).
 * Accepts both path param (/stock/AAPL) and query param (/stock?sym=^GSPC).
 */

const express = require("express");
const router  = express.Router();
const stockService = require("../services/stockService");

// Shared validation — allows letters, digits, dot, hyphen, leading ^ for indices
const TICKER_RE = /^\^?[A-Za-z0-9][A-Za-z0-9.\-]{0,14}$/;

// GET /api/stock?sym=^GSPC&period=2d&interval=1h  (index-safe, no path encoding)
router.get("/", async (req, res, next) => {
  try {
    const { sym, period = "5d", interval = "1h" } = req.query;
    if (!sym || !TICKER_RE.test(sym)) {
      return res.status(400).json({ error: "Invalid ticker symbol" });
    }
    const data = await stockService.getStockData(sym.toUpperCase(), period, interval);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// GET /api/stock/AAPL?period=5d&interval=1h  (normal tickers — no ^ prefix)
router.get("/:ticker", async (req, res, next) => {
  try {
    const { ticker } = req.params;
    const { period = "5d", interval = "1h" } = req.query;

    if (!ticker || !TICKER_RE.test(ticker)) {
      return res.status(400).json({ error: "Invalid ticker symbol" });
    }

    const data = await stockService.getStockData(ticker.toUpperCase(), period, interval);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
