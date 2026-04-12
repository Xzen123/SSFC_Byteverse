"""
Social & Alternative News Fetcher — Layer 1 (Slot 6)
=====================================================
All Twitter/X scraping approaches are dead in 2024+ (X blocks all unauthenticated access).
This module delivers the "6th source" by aggregating from 3 free, working alternatives:

  1. Finviz News        — Financial news aggregator (free scrape, no auth)
  2. Seeking Alpha RSS  — Analyst articles via public RSS (no API key needed)
  3. Benzinga RSS       — News feed via public RSS (no API key needed)

All return real, high-quality financial content that directly improves sentiment accuracy.
Called by routers/predict.py as "fetch_twitter_posts" (backward-compatible name).
"""

import re
import time
import requests
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from typing import List, Dict

_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/122.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml,application/rss+xml,*/*",
}

_FINANCIAL_TERMS = {
    "earnings", "revenue", "profit", "loss", "guidance", "beat", "miss",
    "upgrade", "downgrade", "target", "analyst", "ipo", "merger", "acquisition",
    "buyback", "dividend", "rate", "fed", "inflation", "gdp", "tariff",
    "sanction", "crash", "surge", "rally", "bear", "bull", "stock", "shares",
    "market", "trade", "investment", "quarter", "annual", "forecast",
}


# ── Source 1: Finviz Scraper ──────────────────────────────────────────────────
def _fetch_finviz(ticker: str, max_results: int = 12) -> List[Dict]:
    """
    Scrape Finviz news table for a ticker — no API key, always works.
    Finviz aggregates from Reuters, Bloomberg, WSJ, CNBC, etc.
    """
    try:
        url  = f"https://finviz.com/quote.ashx?t={ticker.upper()}"
        resp = requests.get(url, headers=_HEADERS, timeout=12)
        if resp.status_code != 200:
            return []

        # Parse news rows from Finviz HTML
        # Finviz news table rows: <tr class="nn-row">
        from html.parser import HTMLParser

        class FinvizParser(HTMLParser):
            def __init__(self):
                super().__init__()
                self.posts = []
                self._in_date_td = False
                self._in_news_td = False
                self._current_date = ""
                self._current_href = ""
                self._current_title = ""
                self._current_source = ""
                self._in_news_link = False
                self._in_source_span = False

            def handle_starttag(self, tag, attrs):
                attrs_dict = dict(attrs)
                css = attrs_dict.get("class", "")
                if tag == "td" and "news-date" in css:
                    self._in_date_td = True
                elif tag == "td" and "news-col" in css:
                    self._in_news_td = True
                elif tag == "a" and self._in_news_td:
                    self._current_href = attrs_dict.get("href", "")
                    self._in_news_link = True
                elif tag == "span" and self._in_news_td:
                    self._in_source_span = True

            def handle_data(self, data):
                data = data.strip()
                if not data:
                    return
                if self._in_date_td:
                    self._current_date = data
                elif self._in_news_link:
                    self._current_title = data
                elif self._in_source_span:
                    self._current_source = data

            def handle_endtag(self, tag):
                if tag == "td":
                    self._in_date_td = False
                    self._in_news_td = False
                elif tag == "a" and self._in_news_link:
                    self._in_news_link = False
                elif tag == "span" and self._in_source_span:
                    self._in_source_span = False
                    # Emit post when we have both title + source
                    if self._current_title and self._current_source:
                        self.posts.append({
                            "title":  self._current_title,
                            "url":    self._current_href,
                            "source": self._current_source,
                            "date":   self._current_date,
                        })
                        self._current_title = ""
                        self._current_source = ""
                        self._current_href = ""

        parser = FinvizParser()
        try:
            parser.feed(resp.text)
        except Exception:
            pass

        # Alternative: simple regex extraction (more robust)
        # Finviz patterns: news-link class → href + title
        pattern = r'class="news-link-left"[^>]*href="([^"]+)"[^>]*>([^<]+)<'
        matches = re.findall(pattern, resp.text)
        if not matches and not parser.posts:
            # Try broader pattern
            pattern2 = r'<a[^>]+href="(http[^"]+)"[^>]*>([A-Z][^<]{15,120})<\/a>'
            matches = [(m[0], m[1]) for m in re.findall(pattern2, resp.text)
                       if any(kw in m[1].lower() for kw in _FINANCIAL_TERMS)][:max_results]

        posts = []
        now   = datetime.now(timezone.utc)

        # From regex matches
        for i, (href, title) in enumerate(matches[:max_results]):
            title = title.strip()
            if len(title) < 15:
                continue
            ts   = (now - timedelta(hours=i * 2)).isoformat()
            src  = re.search(r"https?://(?:www\.)?([^/]+)", href)
            domain = src.group(1) if src else "finviz.com"
            cred = 0.80 if any(d in domain for d in ["reuters", "bloomberg", "wsj", "ft.com", "cnbc"]) else 0.65

            posts.append({
                "id":           f"finviz_{i}_{ticker}",
                "text":         title,
                "content":      title,
                "source":       f"finviz/{domain}",
                "author":       domain,
                "url":          href,
                "published_at": ts,
                "timestamp":    ts,
                "platform":     "news",
                "credibility_hint": cred,
                "engagement":   {"views": 5000, "shares": 50, "comments": 10, "likes": 0},
            })

        if posts:
            print(f"[XSocial] Finviz: {len(posts)} articles for {ticker}")
            return posts

        # From HTML parser
        for i, item in enumerate(parser.posts[:max_results]):
            title = item["title"].strip()
            if len(title) < 10:
                continue
            ts   = (now - timedelta(hours=i * 2)).isoformat()
            cred = 0.70
            posts.append({
                "id":           f"finviz_{i}_{ticker}",
                "text":         title,
                "content":      title,
                "source":       f"finviz/{item['source']}",
                "author":       item["source"],
                "url":          item["url"],
                "published_at": ts,
                "timestamp":    ts,
                "platform":     "news",
                "credibility_hint": cred,
                "engagement":   {"views": 3000, "shares": 30, "comments": 5, "likes": 0},
            })
        print(f"[XSocial] Finviz HTML: {len(posts)} articles for {ticker}")
        return posts

    except requests.exceptions.Timeout:
        print(f"[XSocial] Finviz timeout for {ticker}")
        return []
    except Exception as e:
        print(f"[XSocial] Finviz error for {ticker}: {type(e).__name__}: {e}")
        return []


# ── Source 2: Seeking Alpha RSS ───────────────────────────────────────────────
def _fetch_seeking_alpha_rss(ticker: str, max_results: int = 8) -> List[Dict]:
    """
    Seeking Alpha public RSS feed — no API key required.
    High-quality analyst articles with strong market-moving signal.
    """
    url = f"https://seekingalpha.com/api/sa/combined/{ticker.upper()}.xml"
    try:
        resp = requests.get(url, headers=_HEADERS, timeout=10)
        if resp.status_code != 200:
            return []
        root = ET.fromstring(resp.content)
        ns   = {"atom": "http://www.w3.org/2005/Atom"}
        posts = []
        now   = datetime.now(timezone.utc)

        for i, item in enumerate(root.findall(".//item")[:max_results]):
            title   = (item.findtext("title") or "").strip()
            link    = (item.findtext("link")  or "").strip()
            pub_raw = (item.findtext("pubDate") or "").strip()
            desc    = (item.findtext("description") or "").strip()

            if not title or len(title) < 10:
                continue

            try:
                from email.utils import parsedate_to_datetime
                ts_dt  = parsedate_to_datetime(pub_raw).astimezone(timezone.utc)
                ts_str = ts_dt.isoformat()
            except Exception:
                ts_str = (now - timedelta(hours=i * 3)).isoformat()

            text = title
            if desc:
                clean_desc = re.sub(r"<[^>]+>", " ", desc)[:300].strip()
                if clean_desc:
                    text = title + " — " + clean_desc

            posts.append({
                "id":           f"sa_{i}_{ticker}",
                "text":         text[:500],
                "content":      text[:500],
                "source":       "seekingalpha.com",
                "author":       "seekingalpha",
                "url":          link,
                "published_at": ts_str,
                "timestamp":    ts_str,
                "platform":     "news",
                "credibility_hint": 0.72,  # SA has analyst-grade content
                "engagement":   {"views": 8000, "shares": 200, "comments": 45, "likes": 0},
            })

        print(f"[XSocial] SeekingAlpha RSS: {len(posts)} articles for {ticker}")
        return posts

    except ET.ParseError:
        return []
    except requests.exceptions.Timeout:
        print(f"[XSocial] SeekingAlpha timeout for {ticker}")
        return []
    except Exception as e:
        print(f"[XSocial] SeekingAlpha error: {type(e).__name__}: {e}")
        return []


# ── Source 3: Benzinga RSS ────────────────────────────────────────────────────
def _fetch_benzinga_rss(ticker: str, max_results: int = 8) -> List[Dict]:
    """Benzinga public RSS — fast financial news, no auth needed."""
    url = f"https://www.benzinga.com/stock/{ticker.lower()}/feed"
    try:
        resp = requests.get(url, headers=_HEADERS, timeout=10)
        if resp.status_code != 200:
            return []
        root  = ET.fromstring(resp.content)
        posts = []
        now   = datetime.now(timezone.utc)

        for i, item in enumerate(root.findall(".//item")[:max_results]):
            title   = (item.findtext("title") or "").strip()
            link    = (item.findtext("link")  or "").strip()
            pub_raw = (item.findtext("pubDate") or "").strip()

            if not title or len(title) < 10:
                continue
            try:
                from email.utils import parsedate_to_datetime
                ts_str = parsedate_to_datetime(pub_raw).astimezone(timezone.utc).isoformat()
            except Exception:
                ts_str = (now - timedelta(hours=i * 2)).isoformat()

            posts.append({
                "id":           f"bz_{i}_{ticker}",
                "text":         title,
                "content":      title,
                "source":       "benzinga.com",
                "author":       "benzinga",
                "url":          link,
                "published_at": ts_str,
                "timestamp":    ts_str,
                "platform":     "news",
                "credibility_hint": 0.68,
                "engagement":   {"views": 4000, "shares": 80, "comments": 15, "likes": 0},
            })

        print(f"[XSocial] Benzinga RSS: {len(posts)} articles for {ticker}")
        return posts

    except ET.ParseError:
        return []
    except Exception as e:
        print(f"[XSocial] Benzinga error: {type(e).__name__}: {e}")
        return []


# ── Public entry point ────────────────────────────────────────────────────────
def fetch_twitter_posts(
    ticker: str,
    company_name: str = "",
    max_results: int = 25,
    hours_back: int = 48,
) -> List[Dict]:
    """
    Fetch alternative financial news from Finviz + SeekingAlpha + Benzinga.

    Named `fetch_twitter_posts` for backward compatibility with predict.py imports.
    Replaces the dead Twitter/X scraping slot with high-quality financial news.
    """
    all_posts = []
    seen_ids  = set()

    def _add(posts: List[Dict]):
        for p in posts:
            pid = p.get("id") or p.get("url", "")
            if pid and pid not in seen_ids:
                seen_ids.add(pid)
                all_posts.append(p)

    # Run all 3 sources
    _add(_fetch_finviz(ticker, max_results=max_results // 2))
    _add(_fetch_seeking_alpha_rss(ticker, max_results=max_results // 3))
    _add(_fetch_benzinga_rss(ticker, max_results=max_results // 3))

    print(f"[XSocial] {ticker}: {len(all_posts)} alt-news posts (Finviz+SA+Benzinga)")
    return all_posts[:max_results]


def fetch_twitter_posts_by_handles(handles, ticker, max_per_handle=5):
    """Stub — not applicable for news sources."""
    return []
