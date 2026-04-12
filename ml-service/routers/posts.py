"""
ML Service — Routers
Posts router: fetches + filters authority posts from GDELT/Reddit
"""

from fastapi import APIRouter, HTTPException, Query
from services.news_fetcher import fetch_news_posts
from services.authority_filter import filter_authority_posts
from services.sentiment import batch_analyze
from services.stock_fetcher import fetch_stock_data

router = APIRouter()


@router.get("/{ticker}")
async def get_authority_posts(
    ticker: str,
    max_results: int = Query(30, ge=1, le=100),
):
    """
    Fetch news articles for a ticker, filter to authority-only posts,
    and run sentiment analysis on each post.
    """
    import re as _re
    if not ticker or len(ticker) > 15 or not _re.match(r'^[A-Z0-9][A-Z0-9.\-]{0,14}$', ticker.upper()):
        raise HTTPException(status_code=400, detail="Invalid ticker symbol")

    ticker = ticker.upper()

    # Get company name for better GDELT query
    stock_data = fetch_stock_data(ticker, period="1d", interval="1d")
    company_name = stock_data.get("info", {}).get("name", ticker)

    # Fetch raw posts from GDELT
    raw_posts = fetch_news_posts(ticker, company_name=company_name, max_results=max_results)

    # Run sentiment analysis on all posts
    posts_with_sentiment = batch_analyze(raw_posts)

    # Filter to authority posts only
    authority_posts = filter_authority_posts(posts_with_sentiment, ticker)

    # If no authority posts found, return top-credibility posts as fallback
    if not authority_posts:
        # Return top credibility news with default authority info
        fallback = []
        for post in posts_with_sentiment[:10]:
            post["authority"] = {
                "type": "news",
                "name": post.get("source", "News Source"),
                "company": "N/A",
                "tickers": [ticker],
                "credibility_score": post.get("credibility_hint", 0.5),
                "match_method": "credibility_fallback",
            }
            fallback.append(post)
        return {
            "ticker": ticker,
            "posts": fallback,
            "total": len(fallback),
            "authority_filtered": False,
            "note": "No verified authority posts found. Showing highest-credibility news sources.",
        }

    return {
        "ticker": ticker,
        "posts": authority_posts,
        "total": len(authority_posts),
        "authority_filtered": True,
    }
