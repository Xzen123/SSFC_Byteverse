"""
ML Service — Routers
Stock data router: serves OHLCV data from yfinance
"""

from fastapi import APIRouter, HTTPException, Query
from services.stock_fetcher import fetch_stock_data

router = APIRouter()


@router.get("/{ticker}")
async def get_stock_data(
    ticker: str,
    period: str = Query("5d", description="Period: 1d, 5d, 1mo"),
    interval: str = Query("1h", description="Interval: 1m, 5m, 15m, 1h, 1d"),
):
    """
    Fetch OHLCV stock data for a given ticker from yfinance.
    Falls back to sample data if yfinance is unavailable.
    """
    if not ticker or len(ticker) > 10:
        raise HTTPException(status_code=400, detail="Invalid ticker symbol")

    data = fetch_stock_data(ticker.upper(), period=period, interval=interval)

    if not data:
        raise HTTPException(status_code=404, detail=f"No data found for ticker: {ticker}")

    return data
