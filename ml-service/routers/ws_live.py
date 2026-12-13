"""
WebSocket Router — Real-time Live Feed (Layer 9)
================================================
Provides a WebSocket endpoint that streams scored posts and market alerts
to the frontend in real time, without requiring page refresh.

Endpoint: ws://localhost:8000/ws/live/{ticker}

Protocol:
  - Client connects with a ticker symbol
  - Server sends a 'hello' handshake
  - Every 30 seconds, server fetches fresh posts, scores them, and streams
    each scored post as a JSON message to the client
  - Client can send 'ping' to keep connection alive
  - Server sends 'heartbeat' every 15s if no data to push

Message format:
  {
    "type": "post" | "alert" | "heartbeat" | "hello" | "error",
    "data": { ... }
  }
"""

import asyncio
import json
from datetime import datetime, timezone
from typing import Dict, Set

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()

# Track active connections per ticker
_connections: Dict[str, Set[WebSocket]] = {}


async def _broadcast(ticker: str, message: dict):
    """Send a message to all WebSocket clients watching a ticker."""
    conns = _connections.get(ticker.upper(), set())
    dead = set()
    for ws in conns:
        try:
            await ws.send_json(message)
        except Exception:
            dead.add(ws)
    for ws in dead:
        conns.discard(ws)


async def _fetch_and_stream(ticker: str, ws: WebSocket):
    """
    Background task: fetch fresh posts every 30s and stream to client.
    Uses the same L1 sources as the predict endpoint.
    """
    try:
        from services.google_news_fetcher import fetch_google_news
        from services.stocktwits_fetcher import fetch_stocktwits
        from services.sentiment import batch_analyze
        from services.ultimatum_detector import batch_detect as batch_detect_ultimatums
        from services.entity_extractor import batch_extract as batch_extract_entities
    except ImportError as e:
        await ws.send_json({"type": "error", "data": {"message": f"Service unavailable: {e}"}})
        return

    loop = asyncio.get_running_loop()   # get_event_loop() deprecated in Python 3.10+

    while True:
        try:
            # Fetch fresh data from 2 fastest sources (non-blocking)
            gnews_posts, st_posts = await asyncio.gather(
                loop.run_in_executor(None, fetch_google_news, ticker, ticker, 15),
                loop.run_in_executor(None, fetch_stocktwits, ticker, 15),
            )

            all_posts = gnews_posts + st_posts
            if not all_posts:
                await ws.send_json({
                    "type": "heartbeat",
                    "data": {"timestamp": datetime.now(timezone.utc).isoformat(), "ticker": ticker}
                })
                await asyncio.sleep(30)
                continue

            # Score and enrich in executor (CPU-bound)
            def _score(posts):
                posts = batch_analyze(posts)
                posts = batch_detect_ultimatums(posts)
                posts = batch_extract_entities(posts)
                return posts

            scored = await loop.run_in_executor(None, _score, all_posts)

            # Stream each high-signal post to client
            sent = 0
            for p in scored:
                s = p.get("sentiment", {})
                score = abs(s.get("composite_score", 0))
                if score < 0.05:
                    continue  # skip near-neutral posts

                ult = p.get("ultimatum", {})
                ult_detected = ult.get("ultimatum_detected", ult.get("detected", False))
                ult_score = ult.get("ultimatum_score", ult.get("score", 0))
                msg = {
                    "type": "post",
                    "data": {
                        "text":         p.get("text", "")[:300],
                        "source":       p.get("source", ""),
                        "platform":     p.get("platform", "news"),
                        "url":          p.get("url", ""),
                        "published_at": p.get("published_at") or p.get("timestamp"),
                        "sentiment": {
                            "composite_score": round(s.get("composite_score", 0), 4),
                            "label":           s.get("label", "NEUTRAL"),
                            "risk_tier":       s.get("risk_tier", "LOW"),
                        },
                        "ultimatum": {
                            "detected": ult_detected,
                            "score":    round(ult_score, 4),
                        },
                        "entities": {
                            "countries": (p.get("entities") or {}).get("countries", []),
                            "sectors":   (p.get("entities") or {}).get("sectors", []),
                        },
                        "credibility_hint": p.get("credibility_hint", 0.45),
                        "ticker": ticker,
                        "stream_timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                }

                # Flag high-impact as alert
                if s.get("risk_tier") in ("HIGH", "CRITICAL") or ult_detected:
                    msg["type"] = "alert"

                await ws.send_json(msg)
                sent += 1

                if sent >= 10:  # cap per-cycle burst to avoid flooding
                    break

            await asyncio.sleep(30)   # poll every 30 seconds

        except WebSocketDisconnect:
            break
        except Exception as e:
            try:
                await ws.send_json({"type": "error", "data": {"message": str(e)}})
            except Exception:
                break
            await asyncio.sleep(30)


@router.websocket("/live/{ticker}")
async def live_feed(ws: WebSocket, ticker: str):
    """
    WebSocket live feed for a specific ticker.
    Streams scored posts every 30s; flags high-risk posts as 'alert' type.

    Usage:
        const ws = new WebSocket('ws://localhost:8000/ws/live/AAPL');
        ws.onmessage = (e) => console.log(JSON.parse(e.data));
    """
    ticker = ticker.upper().strip()
    await ws.accept()

    # Register connection
    if ticker not in _connections:
        _connections[ticker] = set()
    _connections[ticker].add(ws)

    # Send hello handshake
    await ws.send_json({
        "type": "hello",
        "data": {
            "ticker": ticker,
            "message": f"Connected to live feed for {ticker}",
            "poll_interval_seconds": 30,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    })

    # Start background streaming task
    stream_task = asyncio.create_task(_fetch_and_stream(ticker, ws))

    try:
        # Keep connection alive, handle ping from client
        while True:
            try:
                raw = await asyncio.wait_for(ws.receive_text(), timeout=60)
                if raw.strip().lower() == "ping":
                    await ws.send_json({
                        "type": "heartbeat",
                        "data": {"timestamp": datetime.now(timezone.utc).isoformat()}
                    })
            except asyncio.TimeoutError:
                # Client silent for 60s, send heartbeat
                await ws.send_json({
                    "type": "heartbeat",
                    "data": {"timestamp": datetime.now(timezone.utc).isoformat()}
                })
            except WebSocketDisconnect:
                break

    finally:
        stream_task.cancel()
        _connections.get(ticker, set()).discard(ws)
        print(f"[WS] {ticker}: client disconnected")
