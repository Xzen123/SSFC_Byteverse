"""
ML Service — Routers
Posts router: fetches + filters authority posts from GDELT/Reddit
"""

import asyncio
from fastapi import APIRouter, HTTPException, Query
from services.news_fetcher import fetch_news_posts
from services.google_news_fetcher import fetch_google_news
from services.yahoo_news_fetcher import fetch_yahoo_finance_news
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
    Fetch news articles for a ticker across GDELT, Google News, and Yahoo Finance,
    filter to authority-only posts, and run sentiment analysis on each post.
    """
    import re as _re
    if not ticker or len(ticker) > 15 or not _re.match(r'^\^?[A-Z0-9][A-Z0-9.\-]{0,14}$', ticker.upper()):
        raise HTTPException(status_code=400, detail="Invalid ticker symbol")

    ticker = ticker.upper()

    # Get company name for better search queries
    stock_data = fetch_stock_data(ticker, period="1d", interval="1d")
    company_name = stock_data.get("info", {}).get("name", ticker)

    # Fetch raw posts concurrently across multiple sources so GDELT 429 never empties the feed
    loop = asyncio.get_running_loop()
    gdelt_posts, gnews_posts, yahoo_posts = await asyncio.gather(
        loop.run_in_executor(None, fetch_news_posts, ticker, company_name, max_results),
        loop.run_in_executor(None, fetch_google_news, ticker, company_name, max_results),
        loop.run_in_executor(None, fetch_yahoo_finance_news, ticker, min(max_results, 20)),
    )

    seen_titles: set = set()
    raw_posts = []
    for p in gdelt_posts + gnews_posts + yahoo_posts:
        title = p.get("text", "").strip().lower()[:80]
        if title and title not in seen_titles:
            seen_titles.add(title)
            raw_posts.append(p)
        if len(raw_posts) >= max_results:
            break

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
