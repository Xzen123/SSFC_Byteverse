"""
Search Router — Live stock search via Yahoo Finance API
Returns ticker suggestions for use in the frontend autocomplete.
"""

import requests
from fastapi import APIRouter

router = APIRouter()

YAHOO_SEARCH_URL = "https://query1.finance.yahoo.com/v1/finance/search"

# Type labels to display
_TYPE_LABEL = {
    "EQUITY":   "Stock",
    "ETF":      "ETF",
    "MUTUALFUND": "Fund",
    "FUTURE":   "Future",
    "INDEX":    "Index",
    "CURRENCY": "Forex",
    "CRYPTOCURRENCY": "Crypto",
    "OPTION":   "Option",
}

# Exchange display names
_EXCHANGE_LABEL = {
    "NMS": "NASDAQ",
    "NYQ": "NYSE",
    "NGM": "NASDAQ",
    "PCX": "NYSE Arca",
    "ASE": "AMEX",
    "BTS": "BATS",
    "LSE": "London SE",
    "NSE": "NSE India",
    "BSE": "BSE India",
    "TSX": "Toronto SE",
    "HKG": "Hong Kong",
    "SHH": "Shanghai",
    "SHZ": "Shenzhen",
    "TYO": "Tokyo",
    "FRA": "Frankfurt",
}


@router.get("/search")
async def search_tickers(q: str, limit: int = 10):
    """
    Proxy Yahoo Finance's /v1/finance/search to get live ticker suggestions.
    Returns up to `limit` results shaped for the frontend dropdown.
    """
    if not q or len(q.strip()) < 1:
        return {"results": []}

    try:
        resp = requests.get(
            YAHOO_SEARCH_URL,
            params={
                "q":           q.strip(),
                "quotesCount": min(limit, 15),
                "newsCount":   0,
                "listsCount":  0,
                "enableFuzzyQuery": True,
                "enableCb":    False,
            },
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Accept":     "application/json",
            },
            timeout=4,
        )
        resp.raise_for_status()
        data = resp.json()
    except Exception as e:
        print(f"[Search] Yahoo Finance search error: {e}")
        return {"results": []}

    quotes = data.get("quotes", [])
    results = []

    for q_item in quotes:
        ticker    = q_item.get("symbol", "").strip()
        name      = (q_item.get("longname") or q_item.get("shortname") or "").strip()
        exch_code = q_item.get("exchDisp") or q_item.get("exchange", "")
        type_code = q_item.get("quoteType", "EQUITY")
        sector    = q_item.get("sector") or _TYPE_LABEL.get(type_code, type_code)
        exchange  = _EXCHANGE_LABEL.get(exch_code, exch_code)

        if not ticker or not name:
            continue

        # Skip options / derivatives noise
        if type_code in ("OPTION", "FUTURE") or "=" in ticker:
            continue

        results.append({
            "ticker":   ticker,
            "name":     name,
            "sector":   sector,
            "exchange": exchange,
            "type":     _TYPE_LABEL.get(type_code, type_code),
        })

    return {"results": results[:limit]}
