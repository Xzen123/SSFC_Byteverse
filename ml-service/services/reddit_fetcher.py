"""
Reddit Fetcher — Public JSON API (No credentials required)
==========================================================
Uses Reddit's public JSON endpoint (reddit.com/r/{sub}/search.json)
which works without OAuth credentials in read-only mode.

Falls back to PRAW if credentials ARE configured (better rate limits).

Free tier: ~60 requests/min via public JSON endpoint.
Most valuable subreddits for stock sentiment:
  - r/wallstreetbets  (retail sentiment, leading indicator)
  - r/stocks          (fundamental analysis)
  - r/investing       (long-term perspective)
  - r/StockMarket     (news discussion)
  - r/options         (derivatives sentiment)
"""

import os
import time
import requests
from typing import List, Dict
from datetime import datetime, timezone

_SUBREDDITS = [
    "wallstreetbets",
    "stocks",
    "investing",
    "StockMarket",
    "options",
]

# Credibility weights per subreddit
_SUB_CREDIBILITY = {
    "investing":       0.70,
    "stocks":          0.65,
    "StockMarket":     0.60,
    "options":         0.60,
    "wallstreetbets":  0.50,
}

# Public JSON API — no OAuth, no credentials
_REDDIT_BASE = "https://www.reddit.com"
_HEADERS = {
    "User-Agent": "SSFC-Financial-Research/1.0 (stock sentiment analysis; educational)",
    "Accept": "application/json",
}


def _fetch_via_public_json(ticker: str, subreddit: str, limit: int = 8) -> List[Dict]:
    """
    Use Reddit's public /search.json endpoint — no credentials needed.
    Reddit allows ~30 req/min on this endpoint without auth.
    """
    url = f"{_REDDIT_BASE}/r/{subreddit}/search.json"
    params = {
        "q":           f'"{ticker}" OR "${ticker}"',
        "sort":        "new",
        "t":           "week",
        "limit":       limit,
        "restrict_sr": "true",
        "type":        "link",
    }
    try:
        resp = requests.get(url, params=params, headers=_HEADERS, timeout=10)
        if resp.status_code == 429:
            print(f"[Reddit] Rate limited on r/{subreddit} — skipping")
            return []
        if resp.status_code != 200:
            return []
        data = resp.json()
        posts = []
        for child in data.get("data", {}).get("children", []):
            d = child.get("data", {})
            if not d:
                continue

            text = d.get("title", "")
            selftext = d.get("selftext", "")
            if selftext and len(selftext) < 1500:
                text += "\n" + selftext

            score      = d.get("score", 0) or 0
            up_ratio   = d.get("upvote_ratio", 0.5) or 0.5
            n_comments = d.get("num_comments", 0) or 0

            credibility = _SUB_CREDIBILITY.get(subreddit, 0.55)
            if up_ratio > 0.85 and score > 100:
                credibility = min(credibility + 0.10, 0.85)
            elif score > 500:
                credibility = min(credibility + 0.05, 0.80)

            created = d.get("created_utc", time.time())
            ts = datetime.fromtimestamp(float(created), tz=timezone.utc).isoformat()

            permalink = d.get("permalink", "")
            posts.append({
                "id":           d.get("id", ""),
                "text":         text.strip()[:2000],
                "content":      text.strip()[:2000],
                "source":       f"r/{subreddit}",
                "author":       d.get("author", "reddit_user"),
                "platform":     "reddit",
                "published_at": ts,
                "timestamp":    ts,
                "credibility_hint": credibility,
                "url":          f"https://reddit.com{permalink}",
                "engagement": {
                    "score":        score,
                    "upvote_ratio": up_ratio,
                    "num_comments": n_comments,
                    "views":        score * 10,  # proxy
                    "shares":       n_comments,
                    "comments":     n_comments,
                },
            })
        return posts

    except requests.exceptions.Timeout:
        print(f"[Reddit] Timeout on r/{subreddit}")
        return []
    except Exception as e:
        print(f"[Reddit] Error on r/{subreddit}: {type(e).__name__}: {e}")
        return []


def _fetch_via_praw(ticker: str, max_results: int) -> List[Dict]:
    """Use PRAW if credentials are configured (better rate limits)."""
    try:
        import praw
    except ImportError:
        return []

    client_id     = os.getenv("REDDIT_CLIENT_ID", "")
    client_secret = os.getenv("REDDIT_CLIENT_SECRET", "")
    if not client_id or not client_secret:
        return []

    try:
        reddit = praw.Reddit(
            client_id=client_id,
            client_secret=client_secret,
            user_agent=os.getenv("REDDIT_USER_AGENT", "SSFC-Financial-Research/1.0"),
        )
        posts    = []
        seen_ids = set()
        per_sub  = max(5, max_results // len(_SUBREDDITS))

        for sub_name in _SUBREDDITS:
            try:
                subreddit = reddit.subreddit(sub_name)
                for submission in subreddit.search(
                    f'"{ticker}" OR "${ticker}"',
                    sort="new", time_filter="week", limit=per_sub,
                ):
                    if submission.id in seen_ids:
                        continue
                    seen_ids.add(submission.id)

                    text = submission.title
                    if submission.selftext and len(submission.selftext) < 2000:
                        text += "\n" + submission.selftext

                    credibility = _SUB_CREDIBILITY.get(sub_name, 0.55)
                    if submission.upvote_ratio > 0.85 and submission.score > 100:
                        credibility = min(credibility + 0.10, 0.85)
                    elif submission.score > 500:
                        credibility = min(credibility + 0.05, 0.80)

                    ts = datetime.fromtimestamp(
                        submission.created_utc, tz=timezone.utc
                    ).isoformat()

                    posts.append({
                        "id":           submission.id,
                        "text":         text.strip(),
                        "content":      text.strip(),
                        "source":       f"r/{sub_name}",
                        "author":       str(submission.author or "reddit_user"),
                        "platform":     "reddit",
                        "published_at": ts,
                        "timestamp":    ts,
                        "credibility_hint": credibility,
                        "url":          f"https://reddit.com{submission.permalink}",
                        "engagement": {
                            "score":        submission.score,
                            "upvote_ratio": submission.upvote_ratio,
                            "num_comments": submission.num_comments,
                            "views":        submission.score * 10,
                            "shares":       submission.num_comments,
                            "comments":     submission.num_comments,
                        },
                    })
                    if len(posts) >= max_results:
                        break
            except Exception as e:
                print(f"[Reddit] PRAW error on r/{sub_name}: {e}")
                continue

        print(f"[Reddit] PRAW: {len(posts)} posts for {ticker}")
        return posts

    except Exception as e:
        print(f"[Reddit] PRAW fatal: {e}")
        return []


def fetch_reddit_posts(ticker: str, max_results: int = 30) -> List[Dict]:
    """
    Fetch posts from financial subreddits for a ticker.

    Strategy:
      1. Try PRAW if credentials are set (best rate limits)
      2. Always fall back to public JSON API (no credentials, always works)
    """
    # Try PRAW first (if credentials available)
    if os.getenv("REDDIT_CLIENT_ID") and os.getenv("REDDIT_CLIENT_SECRET"):
        praw_posts = _fetch_via_praw(ticker, max_results)
        if praw_posts:
            return praw_posts

    # ── Public JSON API (no credentials) ───────────────────────────────────
    all_posts = []
    seen_ids  = set()
    per_sub   = max(4, max_results // len(_SUBREDDITS))

    for i, sub in enumerate(_SUBREDDITS):
        posts = _fetch_via_public_json(ticker, sub, limit=per_sub)
        for p in posts:
            pid = p.get("id") or p.get("url", "")
            if pid and pid not in seen_ids:
                seen_ids.add(pid)
                all_posts.append(p)

        # Stagger requests — Reddit public API is lenient but not unlimited
        if i < len(_SUBREDDITS) - 1 and posts:
            time.sleep(0.4)

        if len(all_posts) >= max_results:
            break

    print(f"[Reddit] Public API: {len(all_posts)} posts for {ticker}")
    return all_posts[:max_results]
