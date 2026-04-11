/**
 * Mongoose Schema — Stock (cached price data)
 */

const mongoose = require("mongoose");

const PricePointSchema = new mongoose.Schema({
  timestamp: { type: String, required: true },
  open: Number,
  high: Number,
  low: Number,
  close: Number,
  volume: Number,
}, { _id: false });

const StockSchema = new mongoose.Schema(
  {
    ticker: { type: String, required: true, uppercase: true, trim: true },
    current_price: { type: Number, required: true },
    change: Number,
    change_pct: Number,
    price_history: [PricePointSchema],
    info: {
      name: String,
      sector: String,
      market_cap: Number,
      pe_ratio: Number,
    },
    source: { type: String, default: "yfinance" },
    fetched_at: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    collection: "stocks",
  }
);

// TTL index: cache for 1 hour
StockSchema.index({ fetched_at: 1 }, { expireAfterSeconds: 3600 });
StockSchema.index({ ticker: 1 });

module.exports = mongoose.model("Stock", StockSchema);
