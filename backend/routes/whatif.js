/**
 * Backend Route — What-If Simulator Proxy
 * Proxies POST /api/whatif to the ML service /whatif endpoint
 */

const express = require("express");
const router = express.Router();
const mlService = require("../services/mlService");

router.post("/", async (req, res, next) => {
  try {
    const { scenario, ticker } = req.body;

    if (!scenario || !scenario.trim()) {
      return res.status(400).json({ error: "scenario text is required" });
    }

    if (scenario.length > 2000) {
      return res.status(400).json({ error: "Scenario too long (max 2000 chars)" });
    }

    const result = await mlService.runWhatIf({ scenario: scenario.trim(), ticker: ticker || "" });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
