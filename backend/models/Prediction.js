/**
 * Mongoose Schema — Prediction (prediction history)
 */

const mongoose = require("mongoose");

const TimeframePredictionSchema = new mongoose.Schema({
  direction: { type: String, enum: ["UP", "DOWN", "STABLE"], required: true },
  confidence: { type: Number, min: 0, max: 100 },
  score: Number,
  sentiment_contribution: Number,
  technical_contribution: Number,
  volume_contribution: Number,
}, { _id: false });

const PredictionSchema = new mongoose.Schema(
  {
    ticker: { type: String, required: true, uppercase: true, trim: true },
    predictions: {
      "1h": TimeframePredictionSchema,
      "4h": TimeframePredictionSchema,
      "24h": TimeframePredictionSchema,
    },
    technical_indicators: {
      rsi: Number,
      rsi_signal: String,
      ma10: Number,
      ma50: Number,
      ma_signal: String,
      volume_trend: String,
      momentum_score: Number,
    },
    risk_level: { type: String, enum: ["LOW", "MEDIUM", "HIGH"] },
    anomalies: [mongoose.Schema.Types.Mixed],
    conflicts: [mongoose.Schema.Types.Mixed],
    reasoning: [String],
    posts_analyzed: Number,
    current_price: Number,
    generated_at: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    collection: "predictions",
  }
);

PredictionSchema.index({ ticker: 1, generated_at: -1 });
// Auto-expire predictions after 24 hours
PredictionSchema.index({ generated_at: 1 }, { expireAfterSeconds: 86400 });

module.exports = mongoose.model("Prediction", PredictionSchema);
