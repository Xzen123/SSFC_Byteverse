/**
 * Backend Route — GET /api/search?q=...&limit=10
 * Proxies ticker search to the ML service (Yahoo Finance)
 */

const express = require("express");
const router  = express.Router();
const axios   = require("axios");
const { ML_URL } = require("../services/mlConfig");

router.get("/", async (req, res, next) => {
  try {
    const { q = "", limit = 10 } = req.query;
    if (typeof q !== "string" || !q.trim()) return res.json({ results: [] });

    const boundedLimit = Math.min(20, Math.max(1, Number(limit) || 10));
    const resp = await axios.get(`${ML_URL}/search`, {
      params: { q: q.trim(), limit: boundedLimit },
      timeout: 6000,
    });
    res.json(resp.data);
  } catch (err) {
    // Return empty results rather than erroring the front-end
    res.json({ results: [] });
  }
});

module.exports = router;
