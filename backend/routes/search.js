/**
 * Backend Route — GET /api/search?q=...&limit=10
 * Proxies ticker search to the ML service (Yahoo Finance)
 */

const express = require("express");
const router  = express.Router();
const axios   = require("axios");

const ML_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

router.get("/", async (req, res, next) => {
  try {
    const { q = "", limit = 10 } = req.query;
    if (!q.trim()) return res.json({ results: [] });

    const resp = await axios.get(`${ML_URL}/search`, {
      params: { q: q.trim(), limit: Number(limit) },
      timeout: 6000,
    });
    res.json(resp.data);
  } catch (err) {
    // Return empty results rather than erroring the front-end
    res.json({ results: [] });
  }
});

module.exports = router;
