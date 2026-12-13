"""
What-If Simulator Router — Layer 9 Frontend
POST /whatif — accepts a hypothetical scenario text and
returns predicted market impact across sectors.
"""

import asyncio
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Optional

from services.sentiment import analyze_sentiment
from services.ultimatum_detector import detect_ultimatum
from services.entity_extractor import extract_entities, SECTOR_KEYWORDS

router = APIRouter()


class WhatIfRequest(BaseModel):
    scenario: str = Field(..., description="Hypothetical scenario text (e.g., 'What if Fed raises rates 50bps?')")
    ticker: Optional[str] = Field(None, description="Optional ticker for context")


@router.post("")
async def whatif_simulation(request: WhatIfRequest):
    """
    Simulate the market impact of a hypothetical scenario.
    Runs NLP + entity extraction + sector mapping on the user's scenario text.

    Returns predicted impact direction + magnitude for each sector.
    """
    scenario = request.scenario.strip()
    if not scenario:
        raise HTTPException(status_code=400, detail="Scenario text is required")

    if len(scenario) > 2000:
        raise HTTPException(status_code=400, detail="Scenario too long (max 2000 chars)")

    # ── Analyze scenario text ──────────────────────────────────────────────────
    sentiment = analyze_sentiment(scenario)
    ultimatum = detect_ultimatum(scenario)
    entities = extract_entities(scenario)

    composite = sentiment.get("composite_score", 0)
    risk_tier = sentiment.get("risk_tier", "LOW")
    sectors_hit = entities.get("sectors", [])
    geo_risk = entities.get("geo_risk_level", "NONE")

    # Apply macro-event directional prior if classifier scores a terse shock neutral
    scenario_l = scenario.lower()
    if abs(composite) < 0.15:
        bearish_macro = (
            "raise rate", "raises rate", "rate hike", "basis point", "bps",
            "tightening", "hawkish", "tariff", "sanction", "recession",
            "default", "inflation surge", "crash", "downgrade", "cut oil", "cuts oil",
        )
        bullish_macro = (
            "cut rate", "cuts rate", "rate cut", "stimulus", "easing",
            "dovish", "qe", "boom", "tax cut",
        )
        if any(k in scenario_l for k in bearish_macro):
            composite = -0.45
            if risk_tier == "LOW":
                risk_tier = "MEDIUM"
        elif any(k in scenario_l for k in bullish_macro):
            composite = 0.45

    # ── Compute sector impacts ─────────────────────────────────────────────────
    sector_impacts = _compute_sector_impacts(
        scenario_lower=scenario_l,
        composite=composite,
        sectors_hit=sectors_hit,
        risk_tier=risk_tier,
        geo_risk=geo_risk,
        ultimatum_score=ultimatum.get("ultimatum_score", 0),
    )

    # ── Generate summary ───────────────────────────────────────────────────────
    summary = _generate_summary(scenario, sentiment, ultimatum, sector_impacts)

    return {
        "scenario": scenario,
        "analysis": {
            "sentiment": sentiment,
            "ultimatum": ultimatum,
            "entities": entities,
        },
        "sector_impacts": sector_impacts,
        "summary": summary,
        "risk_tier": risk_tier,
        "geo_risk": geo_risk,
    }


def _compute_sector_impacts(
    scenario_lower: str,
    composite: float,
    sectors_hit: list,
    risk_tier: str,
    geo_risk: str,
    ultimatum_score: float,
) -> list:
    """
    Map the scenario to per-sector impact predictions.
    """
    # Base impact from sentiment (1h prediction proxy)
    base_impact = composite * 3.0  # ±3% max from pure sentiment

    # Risk multiplier
    risk_mult = {"LOW": 1.0, "MEDIUM": 1.5, "HIGH": 2.0, "CRITICAL": 3.0}.get(risk_tier, 1.0)

    # Geo risk multiplier (for Defense/Gold)
    geo_mult = {"NONE": 1.0, "LOW": 1.0, "MEDIUM": 1.3, "HIGH": 1.8, "CRITICAL": 2.5}.get(geo_risk, 1.0)

    SECTORS_CONFIG = [
        {
            "name": "Defense Stocks",
            "keywords": ["military", "war", "weapon", "defense", "missile", "nato", "conflict", "sanction"],
            "geo_sensitive": True,
            "inverse_sentiment": True,  # fear/threats = bullish for defense
        },
        {
            "name": "Oil / Energy",
            "keywords": ["oil", "opec", "gas", "pipeline", "energy", "embargo", "drilling", "crude"],
            "geo_sensitive": True,
            "inverse_sentiment": False,
        },
        {
            "name": "Gold (XAU)",
            "keywords": ["gold", "inflation", "safe haven", "uncertainty", "crisis", "recession", "fed"],
            "geo_sensitive": True,
            "inverse_sentiment": True,  # fear = bullish gold
        },
        {
            "name": "Crypto (BTC)",
            "keywords": ["bitcoin", "crypto", "blockchain", "regulation", "ban", "cbdc", "defi"],
            "geo_sensitive": False,
            "inverse_sentiment": False,
        },
        {
            "name": "S&P 500",
            "keywords": ["economy", "gdp", "earnings", "market", "stocks", "interest rate", "fed", "growth"],
            "geo_sensitive": False,
            "inverse_sentiment": False,
        },
        {
            "name": "USD/JPY",
            "keywords": ["dollar", "yen", "currency", "forex", "fed", "boj", "rate", "japan"],
            "geo_sensitive": False,
            "inverse_sentiment": False,
        },
    ]

    impacts = []
    for cfg in SECTORS_CONFIG:
        # Check keyword relevance
        keyword_hits = sum(1 for kw in cfg["keywords"] if kw in scenario_lower)
        relevance = min(1.0, keyword_hits * 0.3 + 0.1)

        # Sector in entity-extracted sectors?
        if cfg["name"].split()[0].lower() in [s.lower() for s in sectors_hit]:
            relevance = min(1.0, relevance + 0.3)

        # Direction
        if cfg["inverse_sentiment"]:
            direction_mult = -1.0  # fear/crisis = bullish these assets
        else:
            direction_mult = 1.0

        # Geo sensitivity
        mult = geo_mult if cfg["geo_sensitive"] else 1.0
        mult *= risk_mult

        impact_1h = round(base_impact * direction_mult * relevance * mult * 0.3, 2)
        impact_4h = round(base_impact * direction_mult * relevance * mult * 0.7, 2)
        impact_24h = round(base_impact * direction_mult * relevance * mult * 1.5, 2)

        confidence = int(min(90, 40 + keyword_hits * 15 + relevance * 30))

        trend = "UP" if impact_24h > 0.1 else ("DOWN" if impact_24h < -0.1 else "STABLE")

        def _fmt_pct(val: float) -> str:
            rounded = round(val, 1)
            if abs(rounded) < 0.05:
                return "0.0%"
            return f"{'+' if rounded > 0 else ''}{rounded:.1f}%"

        impacts.append({
            "sector": cfg["name"],
            "1h": _fmt_pct(impact_1h),
            "4h": _fmt_pct(impact_4h),
            "24h": _fmt_pct(impact_24h),
            "confidence": confidence,
            "trend": trend,
            "relevance": round(relevance, 2),
        })

    return impacts


def _generate_summary(scenario: str, sentiment: dict, ultimatum: dict, impacts: list) -> str:
    label = sentiment.get("label", "NEUTRAL")
    risk = sentiment.get("risk_tier", "LOW")
    ult = ultimatum.get("ultimatum_detected", False)

    top_up = [i for i in impacts if i["trend"] == "UP"]
    top_down = [i for i in impacts if i["trend"] == "DOWN"]

    parts = [f"Scenario analysis: {label} sentiment, {risk} risk."]
    if ult:
        parts.append("⚠️ Ultimatum/threat language detected — geopolitical risk elevated.")
    if top_up:
        parts.append(f"Expected to benefit: {', '.join(i['sector'] for i in top_up[:2])}.")
    if top_down:
        parts.append(f"Expected to suffer: {', '.join(i['sector'] for i in top_down[:2])}.")

    return " ".join(parts)
