/**
 * Mongoose Schema — Prediction (prediction history)
 */

const mongoose = require("mongoose");

const TimeframePredictionSchema = new mongoose.Schema({
  direction:              { type: String, enum: ["UP", "DOWN", "STABLE"], required: true },
  confidence:             { type: Number, min: 0, max: 100 },
  score:                  Number,
  sentiment_contribution: Number,
  technical_contribution: Number,
  volume_contribution:    Number,
  shap:                   mongoose.Schema.Types.Mixed,  // SHAP explainability object
}, { _id: false });

const PredictionSchema = new mongoose.Schema(
  {
    ticker:    { type: String, required: true, uppercase: true, trim: true },
    predictions: {
      "1h":  TimeframePredictionSchema,
      "4h":  TimeframePredictionSchema,
      "24h": TimeframePredictionSchema,
    },
    technical_indicators: {
      rsi:            Number,
      rsi_signal:     String,
      ma10:           Number,
      ma50:           Number,
      ma_signal:      String,
      volume_trend:   String,
      momentum_score: Number,
      macd:           Number,
      macd_signal:    Number,
      atr:            Number,
    },
    risk_level:     { type: String, enum: ["LOW", "MEDIUM", "HIGH"] },
    anomalies:      [mongoose.Schema.Types.Mixed],
    conflicts:      [mongoose.Schema.Types.Mixed],
    reasoning:      [String],
    posts_analyzed: Number,
    current_price:  Number,
    generated_at:   { type: Date, default: Date.now },

    // ── SSFC Advanced Fields ─────────────────────────────────────────────────
    confidence_fusion_index: mongoose.Schema.Types.Mixed,  // full CFI object
    causality:               mongoose.Schema.Types.Mixed,  // Granger causality result
    ultimatum_detected:      { type: Boolean, default: false },
    bot_detection:           mongoose.Schema.Types.Mixed,  // HFT bot detection result
    macro_overlay:           mongoose.Schema.Types.Mixed,  // macro regime data
    geo_heatmap:             [mongoose.Schema.Types.Mixed],// geo risk entries
    model_used:              String,                       // e.g. "xgb_rf_lgb_v6"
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
