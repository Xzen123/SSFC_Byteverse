/**
 * Backend Route — GET /api/stock/:ticker
 * Fetches stock data from Python ML service (which uses yfinance)
 */

const express = require("express");
const router = express.Router();
const stockService = require("../services/stockService");

router.get("/:ticker", async (req, res, next) => {
  try {
    const { ticker } = req.params;
    const { period = "5d", interval = "1h" } = req.query;

    if (!ticker || !/^[A-Za-z.\-]{1,10}$/.test(ticker)) {
      return res.status(400).json({ error: "Invalid ticker symbol" });
    }

    const data = await stockService.getStockData(ticker.toUpperCase(), period, interval);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
