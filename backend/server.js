/**
 * SSFC — Social Signal Financial Causality
 * Node.js/Express Backend — Main server entry point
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
const whatifRoutes = require("./routes/whatif");
const searchRoutes = require("./routes/search");
const errorHandler = require("./middleware/errorHandler");

const app = express();
const PORT = process.env.PORT || 3001;

// ── Security & Middleware ─────────────────────────────────────────────────────
app.use(helmet());
const _ALLOWED_ORIGINS = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .concat(["http://localhost:5174", "http://localhost:5175"]); // Vite fallback ports

app.use(
  cors({
    origin: (origin, cb) => {
      // Allow same-origin / Postman / curl (no origin header) and approved origins
      if (!origin || _ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
      cb(new Error(`CORS: origin '${origin}' not allowed`));
    },
    credentials: true,
  })
);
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
app.use("/api/whatif", whatifRoutes);
app.use("/api/search", searchRoutes);

// ── Health Check ──────────────────────────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "SSFC — Social Signal Financial Causality API",
    version: "3.0.0",
    layers: ["L2_NLP", "L4_Granger", "L5_XGBoost", "L6_BotDetect", "L7_SHAP", "L8_CFI"],
  });
});

app.get("/", (req, res) => {
  res.json({ message: "SSFC Backend API", status: "running", version: "3.0.0" });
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
      console.log(`🚀 SSFC Backend API running at http://localhost:${PORT}`);
      console.log(`📡 ML Service expected at ${process.env.ML_SERVICE_URL || "http://localhost:8000"}`);
    });
  })
  .catch((err) => {
    console.warn("⚠️  MongoDB connection failed — running without database:", err.message);
    app.listen(PORT, () => {
      console.log(`🚀 SSFC Backend running at http://localhost:${PORT} (no DB)`);
    });
  });

module.exports = app;
