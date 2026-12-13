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

    if (typeof scenario !== "string" || !scenario.trim()) {
      return res.status(400).json({ error: "scenario text is required" });
    }

    const cleanScenario = scenario.trim();
    if (cleanScenario.length > 2000) {
      return res.status(400).json({ error: "Scenario too long (max 2000 chars)" });
    }

    const cleanTicker = typeof ticker === "string" ? ticker.trim().toUpperCase() : "";
    const result = await mlService.runWhatIf({ scenario: cleanScenario, ticker: cleanTicker });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
