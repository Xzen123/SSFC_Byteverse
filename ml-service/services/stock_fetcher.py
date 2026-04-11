"""
Stock Data Fetcher — yfinance integration
Fetches OHLCV data and computes basic statistics
"""

import yfinance as yf
import pandas as pd
from datetime import datetime, timedelta
from typing import Optional
import json


def fetch_stock_data(ticker: str, period: str = "5d", interval: str = "1h") -> dict:
    """
    Fetch stock data from yfinance.
    Returns price history, current price, and basic stats.
    Falls back to sample data if API fails.
    """
    try:
        stock = yf.Ticker(ticker)
        hist = stock.history(period=period, interval=interval)

        if hist.empty:
            return _get_sample_stock_data(ticker)

        # Convert to JSON-serializable format
        price_history = []
        for idx, row in hist.iterrows():
            price_history.append({
                "timestamp": idx.isoformat(),
                "open": round(float(row["Open"]), 4),
                "high": round(float(row["High"]), 4),
                "low": round(float(row["Low"]), 4),
                "close": round(float(row["Close"]), 4),
                "volume": int(row["Volume"]),
            })

        info = {}
        try:
            raw_info = stock.info
            info = {
                "name": raw_info.get("longName", ticker),
                "sector": raw_info.get("sector", "N/A"),
                "market_cap": raw_info.get("marketCap", 0),
                "pe_ratio": raw_info.get("trailingPE", None),
                "52w_high": raw_info.get("fiftyTwoWeekHigh", None),
                "52w_low": raw_info.get("fiftyTwoWeekLow", None),
                "avg_volume": raw_info.get("averageVolume", None),
            }
        except Exception:
            info = {"name": ticker, "sector": "N/A"}

        current_price = price_history[-1]["close"] if price_history else 0
        prev_price = price_history[-2]["close"] if len(price_history) > 1 else current_price
        change = round(current_price - prev_price, 4)
        change_pct = round((change / prev_price) * 100, 2) if prev_price != 0 else 0

        return {
            "ticker": ticker.upper(),
            "current_price": current_price,
            "change": change,
            "change_pct": change_pct,
            "price_history": price_history,
            "info": info,
            "fetched_at": datetime.utcnow().isoformat(),
            "source": "yfinance",
        }

    except Exception as e:
        print(f"[StockFetcher] Error fetching {ticker}: {e}")
        return _get_sample_stock_data(ticker)


def _get_sample_stock_data(ticker: str) -> dict:
    """Return synthetic sample data as fallback."""
    import random
    base_price = {"AAPL": 175.0, "TSLA": 250.0, "MSFT": 380.0, "NVDA": 600.0, "AMZN": 185.0}.get(
        ticker.upper(), 100.0
    )

    price_history = []
    now = datetime.utcnow()
    price = base_price

    for i in range(120, 0, -1):
        ts = now - timedelta(hours=i)
        change = random.uniform(-0.015, 0.015)
        price = round(price * (1 + change), 2)
        price_history.append({
            "timestamp": ts.isoformat(),
            "open": round(price * (1 - abs(random.uniform(0, 0.005))), 2),
            "high": round(price * (1 + random.uniform(0, 0.01)), 2),
            "low": round(price * (1 - random.uniform(0, 0.01)), 2),
            "close": price,
            "volume": random.randint(1_000_000, 10_000_000),
        })

    current = price_history[-1]["close"]
    prev = price_history[-2]["close"]
    change = round(current - prev, 2)

    return {
        "ticker": ticker.upper(),
        "current_price": current,
        "change": change,
        "change_pct": round((change / prev) * 100, 2),
        "price_history": price_history,
        "info": {"name": f"{ticker.upper()} Corp", "sector": "Technology"},
        "fetched_at": datetime.utcnow().isoformat(),
        "source": "sample_data",
    }
