"""
StockTwits Fetcher — RSS + Seeking Alpha fallback
(The StockTwits JSON API v2 now returns 403 without an auth token.)
Uses RSS feeds which are still publicly accessible.
"""

import re
import requests
from typing import List, Dict
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

_RSS_URL         = "https://api.stocktwits.com/api/2/streams/symbol/{ticker}.rss"
_SEEKINGALPHA    = "https://seekingalpha.com/symbol/{ticker}.xml"
_BENZINGA_RSS    = "https://www.benzinga.com/stock/{ticker}/feed"
_TIMEOUT         = 8
_HEADERS         = {
    "User-Agent": "Mozilla/5.0 (compatible; SSFC-Research/1.0)",
    "Accept":     "application/rss+xml, application/xml, text/xml, */*",
}


def _parse_rss_date(date_str: str) -> str:
    if not date_str:
        return datetime.now(timezone.utc).isoformat()
    try:
        return parsedate_to_datetime(date_str).astimezone(timezone.utc).isoformat()
    except Exception:
        try:
            return datetime.fromisoformat(date_str.replace("Z", "+00:00")).isoformat()
        except Exception:
            return datetime.now(timezone.utc).isoformat()


def _parse_rss_items(xml: str, source: str, credibility: float) -> List[Dict]:
    posts = []
    for item in re.finditer(r"<item>(.*?)</item>", xml, re.DOTALL):
        body = item.group(1)

        def tag(t):
            m = re.search(rf"<{t}[^>]*>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</{t}>", body, re.DOTALL)
            return (m.group(1).strip() if m else "")

        title   = re.sub(r"<[^>]+>", " ", tag("title")).strip()
        desc    = re.sub(r"<[^>]+>", " ", tag("description")).strip()
        pub_raw = tag("pubDate") or tag("dc:date") or tag("published")
        link    = tag("link") or tag("guid")
        text    = title or desc
        if not text:
            continue
        ts = _parse_rss_date(pub_raw)
        posts.append({
            "text":             text[:500],
            "source":           source,
            "platform":         "social",
            "published_at":     ts,
            "timestamp":        ts,
            "credibility_hint": credibility,
            "url":              link,
        })
    return posts


def fetch_stocktwits(ticker: str, max_results: int = 30) -> List[Dict]:
    """
    Fetch posts for a ticker via StockTwits RSS (preferred) or
    Seeking Alpha / Benzinga RSS as fallbacks.
    """
    ticker = ticker.upper()

    # ── 1. StockTwits RSS ──────────────────────────────────────────────────
    try:
        resp = requests.get(_RSS_URL.format(ticker=ticker), timeout=_TIMEOUT, headers=_HEADERS)
        if resp.status_code == 200 and "<item>" in resp.text:
            posts = _parse_rss_items(resp.text, f"StockTwits/${ticker}", 0.58)
            if posts:
                print(f"[StockTwits] {len(posts)} posts for {ticker} via RSS")
                return posts[:max_results]
    except Exception as e:
        print(f"[StockTwits] RSS error for {ticker}: {e}")

    # ── 2. Seeking Alpha RSS ───────────────────────────────────────────────
    try:
        resp = requests.get(_SEEKINGALPHA.format(ticker=ticker), timeout=_TIMEOUT, headers=_HEADERS)
        if resp.status_code == 200 and "<item>" in resp.text:
            posts = _parse_rss_items(resp.text, f"SeekingAlpha/${ticker}", 0.65)
            if posts:
                print(f"[StockTwits] {len(posts)} SeekingAlpha articles for {ticker}")
                return posts[:max_results]
    except Exception as e:
        print(f"[StockTwits] SeekingAlpha error for {ticker}: {e}")

    # ── 3. Benzinga RSS ────────────────────────────────────────────────────
    try:
        resp = requests.get(_BENZINGA_RSS.format(ticker=ticker.lower()), timeout=_TIMEOUT, headers=_HEADERS)
        if resp.status_code == 200 and "<item>" in resp.text:
            posts = _parse_rss_items(resp.text, f"Benzinga/${ticker}", 0.70)
            if posts:
                print(f"[StockTwits] {len(posts)} Benzinga articles for {ticker}")
                return posts[:max_results]
    except Exception as e:
        print(f"[StockTwits] Benzinga error for {ticker}: {e}")

    print(f"[StockTwits] No data for {ticker}")
    return []


def fetch_stocktwits_trending() -> List[str]:
    try:
        resp = requests.get(
            "https://api.stocktwits.com/api/2/trending/symbols.rss",
            timeout=_TIMEOUT, headers=_HEADERS,
        )
        if resp.status_code == 200:
            return re.findall(r"<title>\$([A-Z]+)</title>", resp.text)
    except Exception:
        pass
    return []
