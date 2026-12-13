/**
 * Backend Route — GET /api/posts/:ticker
 * Fetches authority posts from ML service
 */

const express = require("express");
const router = express.Router();
const postsService = require("../services/postsService");

const TICKER_RE = /^\^?[A-Za-z0-9][A-Za-z0-9.\-]{0,14}$/;

router.get("/:ticker", async (req, res, next) => {
  try {
    const { ticker } = req.params;
    const { max = "30" } = req.query;

    if (!ticker || !TICKER_RE.test(ticker)) {
      return res.status(400).json({ error: "Invalid ticker symbol" });
    }

    const parsedMax = Math.min(100, Math.max(1, parseInt(max, 10) || 30));
    const data = await postsService.getAuthorityPosts(ticker.toUpperCase(), parsedMax);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
