"""
Google News Fetcher Service
Scrapes Google News headlines for a stock ticker using RSS feeds.
No API key required. Falls back gracefully on failure.
"""

import requests
import xml.etree.ElementTree as ET
import urllib.parse
from datetime import datetime, timezone
from typing import List, Dict
from email.utils import parsedate_to_datetime


GOOGLE_NEWS_RSS = "https://news.google.com/rss/search"

# Credibility map for known financial news domains
_HIGH_CRED = {
    "reuters.com", "bloomberg.com", "wsj.com", "ft.com",
    "barrons.com", "cnbc.com", "apnews.com", "marketwatch.com",
}
_MED_CRED = {
    "seekingalpha.com", "thestreet.com", "benzinga.com",
    "yahoo.com", "fool.com", "investopedia.com", "businessinsider.com",
    "forbes.com", "fortune.com",
}


def fetch_google_news(ticker: str, company_name: str = "", max_results: int = 30) -> List[Dict]:
    """
    Fetch recent Google News articles for a stock ticker via RSS.
    Returns list of post dicts in the standard normalized format.
    """
    query = _build_query(ticker, company_name)
    encoded = urllib.parse.quote(query)
    url = f"{GOOGLE_NEWS_RSS}?q={encoded}&hl=en-US&gl=US&ceid=US:en"

    try:
        resp = requests.get(url, timeout=12, headers={"User-Agent": "Mozilla/5.0"})
        resp.raise_for_status()
        articles = _parse_rss(resp.text, max_results)
        print(f"[GoogleNews] Fetched {len(articles)} articles for {ticker}")
        return articles

    except requests.exceptions.Timeout:
        print(f"[GoogleNews] Timeout for {ticker}")
        return []
    except Exception as e:
        print(f"[GoogleNews] Error for {ticker}: {e}")
        return []


def _build_query(ticker: str, company_name: str) -> str:
    """Build a focused search query for financial news."""
    parts = [ticker]
    if company_name and company_name.lower() != ticker.lower():
        # Use first 2 words of company name to avoid overly specific queries
        short_name = " ".join(company_name.split()[:2])
        parts.append(f'"{short_name}"')
    parts.append("stock OR earnings OR revenue OR market")
    return " ".join(parts[:2])  # keep query tight


def _parse_rss(xml_text: str, max_results: int) -> List[Dict]:
    """Parse Google News RSS XML into normalized post dicts."""
    posts = []
    try:
        root = ET.fromstring(xml_text)
        channel = root.find("channel")
        if channel is None:
            return []

        items = channel.findall("item")[:max_results]
        for item in items:
            title = _get_text(item, "title")
            url = _get_text(item, "link")
            pub_date = _get_text(item, "pubDate")
            source_el = item.find("source")
            source_name = source_el.text if source_el is not None else "google_news"

            if not title:
                continue

            domain = _extract_domain(url)
            cred = _domain_credibility(domain)
            published_at = _parse_date(pub_date)

            posts.append({
                "id": f"gnews_{abs(hash(url)) % 10**9}",
                "text": title,
                "content": title,
                "source": source_name or domain,
                "author": source_name or domain,
                "url": url,
                "published_at": published_at,
                "source_domain": domain,
                "credibility_hint": cred,
                "platform": "google_news",
                "engagement": {"views": 0, "shares": 0, "comments": 0},
            })
    except ET.ParseError as e:
        print(f"[GoogleNews] XML parse error: {e}")

    return posts


def _get_text(element, tag: str) -> str:
    el = element.find(tag)
    return el.text.strip() if el is not None and el.text else ""


def _extract_domain(url: str) -> str:
    try:
        parsed = urllib.parse.urlparse(url)
        return parsed.netloc.replace("www.", "").split("/")[0]
    except Exception:
        return "unknown"


def _domain_credibility(domain: str) -> float:
    if domain in _HIGH_CRED:
        return 0.9
    elif domain in _MED_CRED:
        return 0.7
    return 0.5


def _parse_date(date_str: str) -> str:
    """Convert RFC 2822 date string to ISO 8601."""
    if not date_str:
        return datetime.now(timezone.utc).isoformat()
    try:
        dt = parsedate_to_datetime(date_str)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.isoformat()
    except Exception:
        return datetime.now(timezone.utc).isoformat()
