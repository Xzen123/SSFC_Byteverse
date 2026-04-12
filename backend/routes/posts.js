/**
 * Backend Route — GET /api/posts/:ticker
 * Fetches authority posts from ML service
 */

const express = require("express");
const router = express.Router();
const postsService = require("../services/postsService");

router.get("/:ticker", async (req, res, next) => {
  try {
    const { ticker } = req.params;
    const { max = 30 } = req.query;

    // Allow: letters, digits, dots (.NS/.BO suffixes), hyphens (BRK-B) — max 15 chars
    if (!ticker || !/^[A-Za-z0-9][A-Za-z0-9.\-]{0,14}$/.test(ticker)) {
      return res.status(400).json({ error: "Invalid ticker symbol" });
    }

    const data = await postsService.getAuthorityPosts(ticker.toUpperCase(), parseInt(max));
    res.json(data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
