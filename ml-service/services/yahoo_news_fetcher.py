"""
Yahoo Finance News Fetcher
Uses yfinance (already installed) to get news for any ticker.
No API key, no rate limits, completely free.

Also pulls from RSS feeds of major financial news sources:
  - Reuters Business
  - CNBC Markets
  - MarketWatch
  - Seeking Alpha (public RSS)
"""

import requests
import re
from typing import List, Dict
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

# Major financial RSS feeds (no API key required)
_RSS_FEEDS = [
    {
        "url": "https://feeds.finance.yahoo.com/rss/2.0/headline?s={ticker}&region=US&lang=en-US",
        "source": "Yahoo Finance",
        "credibility": 0.72,
        "ticker_in_url": True,
    },
    {
        "url": "https://feeds.reuters.com/reuters/businessNews",
        "source": "Reuters",
        "credibility": 0.85,
        "ticker_in_url": False,
    },
    {
        "url": "https://www.cnbc.com/id/100003114/device/rss/rss.html",
        "source": "CNBC Markets",
        "credibility": 0.78,
        "ticker_in_url": False,
    },
    {
        "url": "https://www.marketwatch.com/rss/topstories",
        "source": "MarketWatch",
        "credibility": 0.75,
        "ticker_in_url": False,
    },
    {
        "url": "https://rss.app/feeds/tvqgHCNvfhLi8BhZ.xml",
        "source": "Seeking Alpha",
        "credibility": 0.68,
        "ticker_in_url": False,
    },
]

_TIMEOUT = 8


def _parse_rss_date(date_str: str) -> str:
    """Parse RSS date string to ISO format UTC."""
    if not date_str:
        return datetime.now(timezone.utc).isoformat()
    try:
        dt = parsedate_to_datetime(date_str)
        return dt.astimezone(timezone.utc).isoformat()
    except Exception:
        try:
            dt = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
            return dt.isoformat()
        except Exception:
            return datetime.now(timezone.utc).isoformat()


def _parse_rss_xml(xml_text: str) -> List[Dict]:
    """Minimal RSS parser without external dependencies."""
    items = []
    for item_match in re.finditer(r"<item>(.*?)</item>", xml_text, re.DOTALL):
        item_xml = item_match.group(1)

        def extract(tag: str) -> str:
            m = re.search(rf"<{tag}[^>]*>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</{tag}>", item_xml, re.DOTALL)
            return m.group(1).strip() if m else ""

        title = extract("title")
        description = extract("description")
        pub_date = extract("pubDate") or extract("dc:date") or extract("published")
        link = extract("link") or extract("guid")

        if title:
            text = title
            if description and len(description) < 500:
                # Strip HTML tags from description
                text += " " + re.sub(r"<[^>]+>", " ", description).strip()
            items.append({
                "text": text.strip(),
                "published_at": _parse_rss_date(pub_date),
                "url": link,
            })
    return items


def _extract_yf_news_item(item: dict) -> dict | None:
    """
    Extract a news post from a yfinance news item.
    Handles both old schema (direct keys) and new schema (nested under 'content').

    Old yfinance schema:
      { title, summary, publisher, link, providerPublishTime (Unix int) }

    New yfinance schema (v0.2.40+):
      { id, content: { title, body, summary, pubDate (ISO str), clickThroughUrl, provider: {displayName} } }
    """
    # ── New schema ──────────────────────────────────────────────────────────
    content = item.get("content") or {}
    if content:
        title     = content.get("title", "").strip()
        summary   = content.get("summary", "") or content.get("body", "")
        publisher = (content.get("provider") or {}).get("displayName", "Yahoo Finance")
        link      = (content.get("clickThroughUrl") or {}).get("url", "")
        pub_date  = content.get("pubDate") or content.get("displayDate") or ""
        try:
            ts = datetime.fromisoformat(pub_date.replace("Z", "+00:00")).astimezone(timezone.utc).isoformat()
        except Exception:
            ts = datetime.now(timezone.utc).isoformat()
    else:
        # ── Old schema ──────────────────────────────────────────────────────
        title     = item.get("title", "").strip()
        summary   = item.get("summary", "")
        publisher = item.get("publisher", "") or item.get("source", "Yahoo Finance")
        link      = item.get("link", "") or item.get("url", "")
        pub_ts    = item.get("providerPublishTime") or item.get("publishTime") or 0
        try:
            ts = datetime.fromtimestamp(int(pub_ts), tz=timezone.utc).isoformat()
        except Exception:
            ts = datetime.now(timezone.utc).isoformat()

    if not title:
        return None

    text = title
    if summary and len(summary.strip()) > 10:
        text += " — " + summary.strip()[:300]

    return {
        "text":             text.strip(),
        "source":           publisher or "Yahoo Finance",
        "platform":         "yahoo_finance",
        "published_at":     ts,
        "timestamp":        ts,
        "credibility_hint": 0.72,
        "url":              link,
    }


def fetch_yahoo_finance_news(ticker: str, max_results: int = 20) -> List[Dict]:
    """
    Fetch news for a ticker via yfinance.
    Handles both yfinance <0.2.40 (old schema) and ≥0.2.40 (new schema).
    Falls back to Yahoo Finance ticker RSS on empty/error.
    """
    posts = []
    try:
        import yfinance as yf
        stock      = yf.Ticker(ticker)
        news_items = stock.news or []

        for item in news_items[:max_results * 2]:
            post = _extract_yf_news_item(item)
            if post:
                posts.append(post)

        if posts:
            print(f"[YahooNews] Fetched {len(posts)} articles for {ticker} (yfinance)")
            return posts[:max_results]

    except Exception as e:
        print(f"[YahooNews] yfinance error for {ticker}: {e}")

    # ── Fallback: Yahoo Finance RSS (always has dated items) ─────────────────
    try:
        rss_url = f"https://feeds.finance.yahoo.com/rss/2.0/headline?s={ticker}&region=US&lang=en-US"
        resp = requests.get(rss_url, timeout=_TIMEOUT, headers={
            "User-Agent": "Mozilla/5.0 (compatible; SSFC-Research/1.0)",
            "Accept":     "application/rss+xml, text/xml",
        })
        if resp.status_code == 200:
            rss_posts = _parse_rss_xml(resp.text)
            for item in rss_posts[:max_results]:
                if item.get("text"):
                    posts.append({
                        "text":             item["text"],
                        "source":           "Yahoo Finance RSS",
                        "platform":         "yahoo_finance",
                        "published_at":     item.get("published_at", ""),
                        "timestamp":        item.get("published_at", ""),
                        "credibility_hint": 0.72,
                        "url":              item.get("url", ""),
                    })
            if posts:
                print(f"[YahooNews] Fetched {len(posts)} articles for {ticker} (RSS fallback)")
                return posts
    except Exception as e:
        print(f"[YahooNews] RSS fallback error for {ticker}: {e}")

    print(f"[YahooNews] Fetched 0 articles for {ticker}")
    return []


def fetch_rss_news(ticker: str, max_results: int = 20) -> List[Dict]:
    """
    Fetch from major financial RSS feeds and filter for ticker mentions.
    Works for all tickers without API keys.
    """
    ticker_lower = ticker.lower()
    all_posts: List[Dict] = []
    seen_titles: set = set()

    for feed in _RSS_FEEDS:
        try:
            url = feed["url"]
            if feed.get("ticker_in_url"):
                url = url.format(ticker=ticker)

            resp = requests.get(
                url,
                timeout=_TIMEOUT,
                headers={
                    "User-Agent": "Mozilla/5.0 (compatible; SSFC-Financial-Research)",
                    "Accept": "application/rss+xml, application/xml, text/xml",
                },
            )
            if resp.status_code != 200:
                continue

            items = _parse_rss_xml(resp.text)
            source = feed["source"]
            credibility = feed["credibility"]

            for item in items:
                text = item.get("text", "")
                if not text:
                    continue

                # For non-ticker-specific feeds, filter by mention
                if not feed.get("ticker_in_url"):
                    if ticker_lower not in text.lower() and f"${ticker_lower}" not in text.lower():
                        continue

                title_key = text[:80].lower()
                if title_key in seen_titles:
                    continue
                seen_titles.add(title_key)

                all_posts.append({
                    "text": text,
                    "source": source,
                    "platform": "rss",
                    "published_at": item.get("published_at", ""),
                    "timestamp": item.get("published_at", ""),
                    "credibility_hint": credibility,
                    "url": item.get("url", ""),
                })

                if len(all_posts) >= max_results:
                    break

        except Exception as e:
            print(f"[RSS] Error fetching {feed['source']}: {e}")
            continue

    print(f"[RSS] Fetched {len(all_posts)} articles for {ticker}")
    return all_posts
