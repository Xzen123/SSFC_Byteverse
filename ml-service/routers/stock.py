"""
ML Service — Routers
Stock data router: serves OHLCV data from yfinance.
Supports normal tickers (AAPL, MSFT) and index tickers (^GSPC, ^VIX, ^DJI, ^TNX).
"""

import re as _re
from fastapi import APIRouter, HTTPException, Query
from services.stock_fetcher import fetch_stock_data

router = APIRouter()

# Allow optional leading ^ for market indices (^GSPC, ^VIX, ^TNX, ^DJI, ^IXIC)
_TICKER_RE = _re.compile(r'^\^?[A-Z0-9][A-Z0-9.\-]{0,14}$')


def _validate(ticker: str) -> str:
    """Validate and normalise a ticker symbol. Returns upper-cased ticker or raises 400."""
    t = ticker.strip().upper()
    if not t or len(t) > 16 or not _TICKER_RE.match(t):
        raise HTTPException(status_code=400, detail=f"Invalid ticker symbol: '{ticker}'")
    return t


@router.get("")
async def get_stock_by_query(
    sym:      str = Query(..., description="Ticker symbol, e.g. AAPL or ^GSPC"),
    period:   str = Query("5d", description="Period: 1d, 5d, 1mo"),
    interval: str = Query("1h", description="Interval: 1m, 5m, 15m, 1h, 1d"),
):
    """
    Fetch OHLCV data via query param — avoids URL-encoding issues with ^ index tickers.
    Usage: GET /stock?sym=^GSPC&period=5d&interval=1h
    """
    ticker = _validate(sym)
    data = fetch_stock_data(ticker, period=period, interval=interval)
    if not data:
        raise HTTPException(status_code=404, detail=f"No data found for: {ticker}")
    return data


@router.get("/{ticker}")
async def get_stock_data(
    ticker:   str,
    period:   str = Query("5d", description="Period: 1d, 5d, 1mo"),
    interval: str = Query("1h", description="Interval: 1m, 5m, 15m, 1h, 1d"),
):
    """
    Fetch OHLCV stock data for a given ticker from yfinance.
    Supports regular tickers (AAPL, MSFT) and index tickers (^GSPC, ^VIX).
    """
    ticker = _validate(ticker)
    data = fetch_stock_data(ticker, period=period, interval=interval)
    if not data:
        raise HTTPException(status_code=404, detail=f"No data found for: {ticker}")
    return data
