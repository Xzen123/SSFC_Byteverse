/**
 * Backend Routes — Prediction Proxy
 * Proxies prediction, sector, and what-if calls to the ML service
 * and caches results to MongoDB.
 */

const express = require("express");
const router = express.Router();
const mlService = require("../services/mlService");
const Prediction = require("../models/Prediction");

// POST /api/predict — Main prediction pipeline
router.post("/", async (req, res, next) => {
  try {
    const { ticker, posts, price_history } = req.body;

    if (typeof ticker !== "string" || !ticker.trim()) {
      return res.status(400).json({ error: "ticker is required" });
    }

    // Call ML service
    const prediction = await mlService.getPrediction({ ticker: ticker.trim().toUpperCase(), posts, price_history });

    // Try to cache to MongoDB (non-blocking — fails silently if DB is down)
    try {
      await Prediction.create({
        ticker:                  prediction.ticker,
        predictions:             prediction.predictions,
        technical_indicators:    prediction.technical_indicators,
        risk_level:              prediction.risk_level,
        anomalies:               prediction.anomalies,
        conflicts:               prediction.conflicts,
        reasoning:               prediction.reasoning,
        posts_analyzed:          prediction.posts_analyzed,
        current_price:           prediction.current_price,
        // SSFC core fields
        confidence_fusion_index: prediction.confidence_fusion_index,
        causality:               prediction.causality,
        ultimatum_detected:      prediction.ultimatum_detected,
        bot_detection:           prediction.bot_detection,
        // Extended fields
        macro_overlay:           prediction.macro_overlay,
        geo_heatmap:             prediction.geo_heatmap,
        model_used:              prediction.model_used,
        generated_at:            new Date(prediction.generated_at),
      });
    } catch (_) {
      // DB save failure is non-fatal — prediction still returned to client
    }

    res.json(prediction);
  } catch (err) {
    next(err);
  }
});

// GET /api/predict/sectors — Sector predictions table
router.get("/sectors", async (req, res, next) => {
  try {
    const data = await mlService.getSectorPredictions();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// GET /api/predict/history/:ticker — return recent prediction history
router.get("/history/:ticker", async (req, res, next) => {
  try {
    const { ticker } = req.params;
    // If mongoose is not connected, return empty array gracefully
    const mongoose = require("mongoose");
    if (mongoose.connection.readyState !== 1) {
      return res.json({ ticker: ticker.toUpperCase(), history: [], note: "DB unavailable" });
    }
    const history = await Prediction.find({ ticker: ticker.toUpperCase() })
      .sort({ generated_at: -1 })
      .limit(10)
      .lean();
    res.json({ ticker: ticker.toUpperCase(), history });
  } catch (err) {
    // Non-fatal: DB errors return empty history, not a 500
    res.json({ ticker: req.params.ticker?.toUpperCase(), history: [], error: err.message });
  }
});

// GET /api/predict/model-status
router.get("/model-status", async (req, res, next) => {
  try {
    const status = await mlService.getModelStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
