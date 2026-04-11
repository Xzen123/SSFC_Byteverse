/**
 * Backend Route — POST /api/predict
 * Calls the ML service prediction endpoint and caches result to MongoDB
 */

const express = require("express");
const router = express.Router();
const mlService = require("../services/mlService");
const Prediction = require("../models/Prediction");

router.post("/", async (req, res, next) => {
  try {
    const { ticker, posts, price_history } = req.body;

    if (!ticker) {
      return res.status(400).json({ error: "ticker is required" });
    }

    // Call ML service
    const prediction = await mlService.getPrediction({ ticker, posts, price_history });

    // Try to cache to MongoDB (non-blocking)
    try {
      await Prediction.create({
        ticker: prediction.ticker,
        predictions: prediction.predictions,
        technical_indicators: prediction.technical_indicators,
        risk_level: prediction.risk_level,
        anomalies: prediction.anomalies,
        conflicts: prediction.conflicts,
        reasoning: prediction.reasoning,
        posts_analyzed: prediction.posts_analyzed,
        current_price: prediction.current_price,
        generated_at: new Date(prediction.generated_at),
      });
    } catch (_) {
      // DB save failure is non-fatal
    }

    res.json(prediction);
  } catch (err) {
    next(err);
  }
});

// GET /api/predict/history/:ticker — return recent prediction history
router.get("/history/:ticker", async (req, res, next) => {
  try {
    const { ticker } = req.params;
    const history = await Prediction.find({ ticker: ticker.toUpperCase() })
      .sort({ generated_at: -1 })
      .limit(10)
      .lean();
    res.json({ ticker: ticker.toUpperCase(), history });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
