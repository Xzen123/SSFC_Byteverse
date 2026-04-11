/**
 * Authority-Based Stock Predictor — Node.js/Express Backend
 * Main server entry point
 */

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");

const stockRoutes = require("./routes/stock");
const postsRoutes = require("./routes/posts");
const predictRoutes = require("./routes/predict");
const errorHandler = require("./middleware/errorHandler");

const app = express();
const PORT = process.env.PORT || 3001;

// ── Security & Middleware ─────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:5173" }));
app.use(express.json({ limit: "10mb" }));
app.use(morgan("dev"));

// ── Rate Limiting ─────────────────────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: { error: "Too many requests, please try again later." },
});
app.use("/api/", limiter);

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/stock", stockRoutes);
app.use("/api/posts", postsRoutes);
app.use("/api/predict", predictRoutes);

// ── Health Check ──────────────────────────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "Authority Stock Predictor API", version: "1.0.0" });
});

app.get("/", (req, res) => {
  res.json({ message: "Authority-Based Stock Predictor API", status: "running" });
});

// ── 404 Handler ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// ── Error Handler ─────────────────────────────────────────────────────────────
app.use(errorHandler);

// ── MongoDB Connection ────────────────────────────────────────────────────────
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/stock_predictor";

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("✅ MongoDB connected");
    app.listen(PORT, () => {
      console.log(`🚀 Backend API running at http://localhost:${PORT}`);
      console.log(`📡 ML Service expected at ${process.env.ML_SERVICE_URL || "http://localhost:8000"}`);
    });
  })
  .catch((err) => {
    console.warn("⚠️  MongoDB connection failed — running without database:", err.message);
    // Start server anyway (predictions don't strictly need DB)
    app.listen(PORT, () => {
      console.log(`🚀 Backend API running at http://localhost:${PORT} (no DB)`);
    });
  });

module.exports = app;
