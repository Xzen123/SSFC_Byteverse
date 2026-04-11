"""
ML Service — Routers
Predict router: runs the full prediction pipeline
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import List, Dict, Optional
from services.stock_fetcher import fetch_stock_data
from services.news_fetcher import fetch_news_posts
from services.authority_filter import filter_authority_posts
from services.sentiment import batch_analyze
from services.prediction_engine import run_prediction

router = APIRouter()


class PredictRequest(BaseModel):
    ticker: str = Field(..., description="Stock ticker symbol (e.g., AAPL)")
    posts: Optional[List[Dict]] = Field(None, description="Pre-fetched posts (optional)")
    price_history: Optional[List[Dict]] = Field(None, description="Pre-fetched price data (optional)")


@router.post("")
async def predict_stock(request: PredictRequest):
    """
    Run the full prediction pipeline for a ticker.

    Steps:
      1. Fetch stock price data (or use provided)
      2. Fetch authority posts from GDELT (or use provided)
      3. Run sentiment analysis
      4. Compute technical indicators
      5. Apply weighted prediction formula
      6. Return 1h / 4h / 24h predictions
    """
    ticker = request.ticker.upper()

    if not ticker or len(ticker) > 10:
        raise HTTPException(status_code=400, detail="Invalid ticker symbol")

    # ── 1. Get price history ──────────────────────────────────────────────────
    if request.price_history:
        price_history = request.price_history
        stock_info = {"name": ticker, "sector": "N/A"}
    else:
        stock_data = fetch_stock_data(ticker, period="5d", interval="1h")
        price_history = stock_data.get("price_history", [])
        stock_info = stock_data.get("info", {"name": ticker})

    if not price_history:
        raise HTTPException(status_code=404, detail=f"No price data for ticker: {ticker}")

    # ── 2. Get authority posts ─────────────────────────────────────────────────
    if request.posts:
        # Use provided posts — run sentiment if not already present
        raw_posts = request.posts
        posts_with_sentiment = batch_analyze(raw_posts) if not any("sentiment" in p for p in raw_posts) else raw_posts
        authority_posts = filter_authority_posts(posts_with_sentiment, ticker) if not any("authority" in p for p in raw_posts) else raw_posts
    else:
        company_name = stock_info.get("name", ticker)
        raw_posts = fetch_news_posts(ticker, company_name=company_name, max_results=40)
        posts_with_sentiment = batch_analyze(raw_posts)
        authority_posts = filter_authority_posts(posts_with_sentiment, ticker)

        # Fallback: use top-credibility news if no authority posts found
        if not authority_posts:
            for p in posts_with_sentiment[:15]:
                p["authority"] = {
                    "type": "news",
                    "name": p.get("source", "News"),
                    "company": "N/A",
                    "tickers": [ticker],
                    "credibility_score": p.get("credibility_hint", 0.5),
                    "match_method": "credibility_fallback",
                }
            authority_posts = posts_with_sentiment[:15]

    # ── 3. Run prediction engine ──────────────────────────────────────────────
    result = run_prediction(
        posts=authority_posts,
        price_history=price_history,
        ticker=ticker,
    )

    result["stock_info"] = stock_info
    result["current_price"] = price_history[-1]["close"] if price_history else 0

    return result
