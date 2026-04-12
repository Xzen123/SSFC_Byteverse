"""
GDELT News Fetcher Service
Fetches relevant news articles from the free GDELT 2.0 API.
No API key required.
"""

import requests
from datetime import datetime, timedelta, timezone
from typing import List, Dict
import urllib.parse
import json


GDELT_API_BASE = "https://api.gdeltproject.org/api/v2/doc/doc"


def fetch_news_posts(ticker: str, company_name: str = "", max_results: int = 50) -> List[Dict]:
    """
    Fetch recent news articles from GDELT API about a stock ticker.
    Returns list of post dicts with standardized fields.
    """
    query_terms = _build_query(ticker, company_name)

    params = {
        "query": query_terms,
        "mode": "artlist",
        "maxrecords": max_results,
        "timespan": "3d",  # Last 3 days
        "format": "json",
        "sort": "DateDesc",
    }

    try:
        resp = requests.get(GDELT_API_BASE, params=params, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        articles = data.get("articles", [])
        return [_normalize_article(a) for a in articles]

    except requests.exceptions.HTTPError as e:
        if "429" in str(e):
            print(f"[NewsFetcher] GDELT rate-limited (429) for {ticker} — skipping (other sources active)")
        else:
            print(f"[NewsFetcher] GDELT HTTP error for {ticker}: {e}")
        return []   # ← Return EMPTY, not fake news
    except requests.exceptions.Timeout:
        print(f"[NewsFetcher] GDELT timeout for {ticker} — skipping")
        return []
    except Exception as e:
        print(f"[NewsFetcher] GDELT error for {ticker}: {e}")
        return []


def _build_query(ticker: str, company_name: str) -> str:
    """Build a GDELT query string for a ticker."""
    terms = [f'"{ticker}"']
    if company_name:
        # Take first word of company name (e.g., "Apple" from "Apple Inc.")
        company_short = company_name.split()[0] if company_name else ""
        if company_short and company_short.lower() not in {"inc", "corp", "ltd"}:
            terms.append(f'"{company_short}"')

    # Add financial context terms
    terms.append("(earnings OR revenue OR stock OR market OR CEO OR quarterly)")
    return " AND ".join(terms[:2]) + " " + terms[-1]


def _normalize_article(article: Dict) -> Dict:
    """Convert GDELT article to our standard post format."""
    url = article.get("url", "")
    domain = _extract_domain(url)

    # Determine authority level from source domain
    credibility = _domain_credibility(domain)

    return {
        "id": article.get("url", "")[-32:],  # Use URL tail as ID
        "text": article.get("title", ""),
        "content": article.get("title", ""),
        "source": domain,
        "author": domain,
        "url": url,
        "published_at": article.get("seendate", datetime.utcnow().isoformat()),
        "source_domain": domain,
        "credibility_hint": credibility,
        "platform": "news",
        "engagement": {
            "views": 0,
            "shares": 0,
            "comments": 0,
        },
    }


def _extract_domain(url: str) -> str:
    try:
        parsed = urllib.parse.urlparse(url)
        return parsed.netloc.replace("www.", "")
    except Exception:
        return "unknown"


def _domain_credibility(domain: str) -> float:
    """Map known news domains to base credibility scores."""
    HIGH = {"reuters.com", "bloomberg.com", "wsj.com", "ft.com", "barrons.com", "cnbc.com"}
    MED = {"marketwatch.com", "seekingalpha.com", "thestreet.com", "benzinga.com", "yahoo.com", "fool.com"}

    if domain in HIGH:
        return 0.9
    elif domain in MED:
        return 0.7
    return 0.5


# _get_sample_news removed — fabricated articles biased sentiment and bypassed
# real data signals. When GDELT is rate-limited or down, the system now
# relies on the other 5 live sources (Google News, StockTwits, Reddit,
# Yahoo Finance, X/Twitter) which are always active.
