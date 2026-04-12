"""
Entity Extractor — Layer 2 NLP Intelligence Engine
Rule-based NER to extract:
  - Companies (with ticker mapping)
  - Sectors (Defense, Oil/Energy, Gold, Crypto, Index, Forex)
  - Countries / Geopolitical regions
  - Key financial entities

No external NLP library required — uses curated dictionaries + regex.
"""

import re
from typing import Dict, List, Set


# ── Sector → Tickers mapping ─────────────────────────────────────────────────
SECTOR_TICKERS = {
    "Defense": ["LMT", "RTX", "BA", "NOC", "GD", "LHX", "LDOS", "KTOS", "AVAV"],
    "Oil/Energy": ["XOM", "CVX", "COP", "SLB", "OXY", "MPC", "PSX", "VLO", "HAL"],
    "Gold": ["GLD", "IAU", "GOLD", "NEM", "AEM", "GFI", "AU"],
    "Crypto": ["BTC-USD", "ETH-USD", "COIN", "MSTR", "RIOT", "MARA"],
    "Technology": ["AAPL", "MSFT", "NVDA", "GOOGL", "META", "AMZN", "TSLA"],
    "Finance": ["JPM", "BAC", "GS", "MS", "WFC", "C", "BLK"],
    "Healthcare": ["JNJ", "PFE", "MRK", "ABBV", "BMY", "AMGN", "LLY"],
}

# Sector → keywords that appear in news
SECTOR_KEYWORDS = {
    "Defense": [
        "defense", "military", "pentagon", "army", "navy", "air force",
        "missile", "weapon", "warfare", "combat", "fighter jet", "drone",
        "lockheed", "raytheon", "boeing defense", "northrop", "general dynamics",
        "bae systems", "DARPA", "nato", "arms deal", "defense contract",
        "warship", "submarine", "aircraft carrier", "nuclear weapon",
    ],
    "Oil/Energy": [
        "oil", "crude", "petroleum", "opec", "pipeline", "lng", "natural gas",
        "drilling", "shale", "refinery", "gasoline", "fuel", "energy crisis",
        "exxon", "chevron", "oil field", "brent", "wti", "barrel",
        "fossil fuel", "carbon", "energy", "elektrizität", "electricity",
    ],
    "Gold": [
        "gold", "xau", "bullion", "precious metal", "safe haven", "gold price",
        "gold mine", "newmont", "barrick", "gold standard", "inflation hedge",
    ],
    "Crypto": [
        "bitcoin", "btc", "ethereum", "eth", "crypto", "cryptocurrency",
        "blockchain", "defi", "nft", "stablecoin", "coinbase", "binance",
        "digital currency", "cbdc", "altcoin", "web3",
    ],
    "Finance": [
        "fed rate", "interest rate", "federal reserve", "central bank",
        "jpmorgan", "goldman sachs", "morgan stanley", "bank of america",
        "credit suisse", "bank run", "liquidity", "yield curve",
        "treasury", "bond", "forex", "currency", "swap",
    ],
    "Technology": [
        "semiconductor", "chip", "ai", "artificial intelligence", "machine learning",
        "cloud", "nvidia", "apple", "microsoft", "google", "meta", "amazon",
        "data center", "export control", "chip ban", "tsmc",
    ],
}

# Country → geopolitical risk tier
COUNTRY_RISK = {
    "russia": "HIGH", "ukraine": "HIGH", "iran": "HIGH", "north korea": "CRITICAL",
    "china": "MEDIUM", "taiwan": "HIGH", "israel": "HIGH", "palestine": "HIGH",
    "venezuela": "HIGH", "myanmar": "HIGH", "afghanistan": "HIGH",
    "usa": "LOW", "united states": "LOW", "europe": "LOW", "eu": "LOW",
    "germany": "LOW", "japan": "LOW", "south korea": "LOW",
    "india": "LOW", "brazil": "LOW", "australia": "LOW",
    "saudi arabia": "MEDIUM", "turkey": "MEDIUM",
    "pakistan": "MEDIUM", "egypt": "MEDIUM", "nigeria": "MEDIUM",
    "syria": "CRITICAL", "iraq": "HIGH", "libya": "HIGH", "yemen": "CRITICAL",
    "united kingdom": "LOW", "france": "LOW", "canada": "LOW",
    "mexico": "MEDIUM", "indonesia": "LOW", "south africa": "MEDIUM",
    "ethiopia": "HIGH", "sudan": "HIGH", "somalia": "HIGH",
    "belarus": "HIGH", "serbia": "MEDIUM", "georgia": "MEDIUM",
    "armenia": "MEDIUM", "azerbaijan": "MEDIUM",
}

# Alias → canonical country name (for short forms used in news)
_COUNTRY_ALIASES = {
    "u.s.": "united states", "u.s": "united states",
    " us ": "united states", "america": "united states",
    "american": "united states", "washington": "united states",
    "the fed": "united states", "wall street": "united states",
    "u.k.": "united kingdom", "britain": "united kingdom",
    "british": "united kingdom", "england": "united kingdom",
    "london": "united kingdom",
    "moscow": "russia", "russian": "russia", "kremlin": "russia",
    "beijing": "china", "chinese": "china", "pla": "china",
    "tehran": "iran", "iranian": "iran", "irgc": "iran",
    "pyongyang": "north korea", "dprk": "north korea", "kim jong": "north korea",
    "taipei": "taiwan", "taiwanese": "taiwan",
    "tel aviv": "israel", "israeli": "israel", "idf": "israel",
    "riyadh": "saudi arabia", "aramco": "saudi arabia",
    "new delhi": "india", "indian": "india",
    "tokyo": "japan", "japanese": "japan", "boj": "japan",
    "berlin": "germany", "german": "germany",
    "kyiv": "ukraine", "ukrainian": "ukraine", "kiev": "ukraine",
    "ankara": "turkey", "turkish": "turkey",
    "islamabad": "pakistan", "pakistani": "pakistan",
    "caracas": "venezuela", "maduro": "venezuela",
    "damascus": "syria", "syrian": "syria",
    "baghdad": "iraq", "iraqi": "iraq",
    "tripoli": "libya", "libyan": "libya",
    "sanaa": "yemen", "houthi": "yemen",
    "paris": "france", "french": "france",
    "ottawa": "canada", "canadian": "canada",
    "seoul": "south korea", "korean": "south korea",
    "minsk": "belarus",
}

# Ticker pattern (2-5 uppercase letters, dollar sign optional)
_TICKER_RE = re.compile(r"\$([A-Z]{1,5})\b|(?<!\w)([A-Z]{2,5})(?:-USD)?\b(?!\w)")

# All known tickers (flat set for quick lookup)
_ALL_TICKERS: Set[str] = set()
for tickers in SECTOR_TICKERS.values():
    _ALL_TICKERS.update(t.upper() for t in tickers)

# Common non-ticker uppercase words to filter out
_UPPERCASE_NOISE = {
    "THE", "AND", "OR", "FOR", "NOT", "BUT", "SEC", "FDA", "CEO",
    "CFO", "COO", "IPO", "ETF", "GDP", "CPI", "PPI", "FED", "EU",
    "US", "UK", "UN", "AI", "ML", "API", "PC", "TV", "IT", "IS",
    "US", "IN", "AT", "OF", "TO", "A", "AN", "AS", "BY", "ON",
    "NASA", "DOJ", "DOD", "DHS", "NATO", "OPEC", "WHO", "IMF", "WTO",
}


def extract_entities(text: str, source: str = "") -> Dict:
    """
    Extract financial entities from text.

    Returns:
        {
            sectors: List[str],            # activated sectors
            tickers_mentioned: List[str],  # mentioned tickers
            countries: List[str],          # mentioned countries
            geo_risk_level: str,           # max country risk level
            entity_count: int,             # total significant entities
            sector_scores: Dict[str,float] # relevance score per sector
        }
    """
    if not text or not text.strip():
        return _null_result()

    text_lower = text.lower()
    combined_lower = f"{text_lower} {source.lower()}"

    # ── Sector detection ──────────────────────────────────────────────────────
    sector_scores: Dict[str, float] = {}
    for sector, keywords in SECTOR_KEYWORDS.items():
        hits = sum(1 for kw in keywords if kw in combined_lower)
        if hits > 0:
            sector_scores[sector] = round(min(1.0, hits * 0.2), 3)

    activated_sectors = sorted(sector_scores, key=sector_scores.get, reverse=True)

    # ── Ticker extraction ─────────────────────────────────────────────────────
    raw_matches = _TICKER_RE.findall(text)
    tickers_found = set()
    for m in raw_matches:
        tick = (m[0] or m[1]).upper()
        if tick and tick not in _UPPERCASE_NOISE and (tick in _ALL_TICKERS or len(tick) <= 4):
            tickers_found.add(tick)

    # Also look for explicit sector tickers in text
    for sector, tickers in SECTOR_TICKERS.items():
        for t in tickers:
            if t.lower() in combined_lower:
                tickers_found.add(t.upper())

    # ── Country extraction ────────────────────────────────────────────────────
    countries_found = []
    max_risk = "NONE"
    risk_order = {"CRITICAL": 4, "HIGH": 3, "MEDIUM": 2, "LOW": 1, "NONE": 0}
    for country, risk in COUNTRY_RISK.items():
        if country in text_lower:
            countries_found.append(country)
            if risk_order.get(risk, 0) > risk_order.get(max_risk, 0):
                max_risk = risk

    entity_count = len(tickers_found) + len(activated_sectors) + len(countries_found)

    return {
        "sectors": activated_sectors[:5],  # top 5 sectors
        "tickers_mentioned": sorted(tickers_found),
        "countries": countries_found[:10],
        "geo_risk_level": max_risk,
        "entity_count": entity_count,
        "sector_scores": sector_scores,
    }


def batch_extract(posts: List[Dict]) -> List[Dict]:
    """Enrich a list of posts with entity extraction results."""
    results = []
    for post in posts:
        text = post.get("text", post.get("content", post.get("title", "")))
        source = post.get("source", "")
        entities = extract_entities(text, source=source)
        results.append({**post, "entities": entities})
    return results


def aggregate_sector_exposure(posts: List[Dict]) -> Dict[str, float]:
    """
    Aggregate sector exposure across all posts.
    Returns normalized sector relevance scores.
    """
    totals: Dict[str, float] = {}
    for post in posts:
        entities = post.get("entities", {})
        if not entities:
            entities = extract_entities(
                post.get("text", ""),
                post.get("source", "")
            )
        for sector, score in entities.get("sector_scores", {}).items():
            totals[sector] = totals.get(sector, 0) + score

    if not totals:
        return {}

    max_val = max(totals.values()) or 1.0
    return {s: round(v / max_val, 3) for s, v in sorted(totals.items(), key=lambda x: -x[1])}


def _resolve_aliases(text: str) -> str:
    """Expand country aliases so detection works on short news headlines."""
    for alias, canonical in _COUNTRY_ALIASES.items():
        # Wrap alias in spaces to avoid partial matches
        text = text.replace(alias, f" {canonical} ")
    return text


def get_geo_heatmap_data(posts: List[Dict]) -> List[Dict]:
    """
    Returns per-country risk data for the geo heatmap visualization.
    [{country, risk_level, mention_count, risk_score}]
    Scans both raw text AND pre-extracted entities.countries.
    """
    country_counts: Dict[str, int] = {}

    for post in posts:
        raw_text = (post.get("text", "") + " " + post.get("source", "")).lower()
        expanded = _resolve_aliases(raw_text)

        # Scan text for country keywords (after alias expansion)
        for country in COUNTRY_RISK:
            if country in expanded:
                country_counts[country] = country_counts.get(country, 0) + 1

        # Also use already-extracted entities.countries (may have been set earlier)
        for extracted_country in post.get("entities", {}).get("countries", []):
            c = extracted_country.lower().strip()
            canonical = _COUNTRY_ALIASES.get(c, c)
            if canonical in COUNTRY_RISK:
                country_counts[canonical] = country_counts.get(canonical, 0) + 1

    # Always include a baseline set of major countries even with 0 mentions
    # so the map is never completely empty after a prediction
    BASELINE = {
        "united states": 1, "china": 1, "europe": 1,
        "russia": 0, "india": 0,
    }
    for c, base_count in BASELINE.items():
        if c not in country_counts:
            country_counts[c] = base_count

    risk_num = {"CRITICAL": 1.0, "HIGH": 0.75, "MEDIUM": 0.5, "LOW": 0.25, "NONE": 0.0}
    result = []
    for country, count in sorted(country_counts.items(), key=lambda x: -x[1]):
        if count == 0:
            continue  # skip zero-baseline countries
        risk = COUNTRY_RISK.get(country, "NONE")
        result.append({
            "country": country,
            "risk_level": risk,
            "mention_count": count,
            "risk_score": round(risk_num.get(risk, 0) * min(1.0, count * 0.2), 3),
        })

    return result


def _null_result() -> Dict:
    return {
        "sectors": [],
        "tickers_mentioned": [],
        "countries": [],
        "geo_risk_level": "NONE",
        "entity_count": 0,
        "sector_scores": {},
    }
