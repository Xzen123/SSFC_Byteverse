"""
Entity Graph Intelligence — Layer 5b (Graph-Based)
====================================================
Builds a lightweight NetworkX entity relationship graph from enriched posts,
then propagates sentiment across related assets using a PageRank-inspired walk.

Key design:
  • No heavy dependencies — uses NetworkX (pure Python graph lib)
  • No historical training required — static correlation matrix for propagation
  • Runs in < 10ms per prediction call

Graph structure:
  Nodes: tickers, sectors, macro event types
  Edges: weighted by (co-mention frequency × historical correlation strength)

Propagation rule:
  x_propagated[neighbor] += x_source × edge_weight × decay_factor
  where decay_factor = 0.4 (one-hop) or 0.16 (two-hop)
"""

import numpy as np
from typing import Dict, List, Set

try:
    import networkx as nx
    _NX_AVAILABLE = True
except ImportError:
    _NX_AVAILABLE = False
    print("[EntityGraph] networkx not available — using simple dict propagation")


# ── Static correlation matrix (cross-asset relationships) ────────────────────
# Format: {(ticker_a, ticker_b): correlation_weight ∈ [-1, 1]}
# Negative correlation = inverse relationship (e.g. gold ↑ when USD ↓)

_CORRELATIONS: Dict[tuple, float] = {
    # Tech cluster
    ("AAPL",  "MSFT"): 0.82,  ("AAPL",  "GOOGL"): 0.78,  ("AAPL",  "META"): 0.72,
    ("AAPL",  "NVDA"): 0.68,  ("MSFT",  "GOOGL"): 0.80,  ("MSFT",  "NVDA"): 0.72,
    ("NVDA",  "AMD"):  0.85,  ("META",  "SNAP"):  0.74,
    # Finance cluster
    ("JPM",   "GS"):   0.84,  ("JPM",   "BAC"):  0.87,   ("GS",   "MS"):   0.83,
    # Energy cluster
    ("XOM",   "CVX"):  0.88,  ("XOM",   "COP"): 0.82,
    # Index relationships
    ("SPY",   "QQQ"):  0.90,  ("SPY",   "IWM"): 0.85,
    # Gold vs USD (inverse)
    ("GLD",   "DXY"):  -0.65, ("GLD",   "TLT"): 0.45,
    # Crypto correlation
    ("BTC-USD", "COIN"): 0.80, ("BTC-USD", "MSTR"): 0.75,
    # India
    ("RELIANCE.NS", "TCS.NS"): 0.55, ("INFY.NS", "TCS.NS"): 0.72,
    ("HDFCBANK.NS", "ICICIBANK.NS"): 0.78, ("SBIN.NS", "HDFCBANK.NS"): 0.65,
    # EV cluster (Fix 6: TSLA → EV peers)
    ("TSLA",  "RIVN"):  0.72,  ("TSLA",  "LCID"): 0.68,
    ("TSLA",  "NIO"):   0.65,  ("TSLA",  "XPEV"): 0.62,
    ("TSLA",  "LI"):    0.58,  ("TSLA",  "CHPT"): 0.50,
    ("RIVN",  "LCID"):  0.78,  ("RIVN",  "NIO"):  0.60,
    # EV supply chain adjacency
    ("TSLA",  "PANASONIC"): 0.40, ("TSLA", "ALB"): 0.35,  # battery materials
    ("TSLA",  "ENPH"): 0.38,  # solar/energy adjacency
}

# Sector membership for propagation
_SECTOR_MEMBERS: Dict[str, List[str]] = {
    "technology": ["AAPL", "MSFT", "GOOGL", "META", "NVDA", "AMD", "PLTR", "UBER"],
    "finance":    ["JPM", "GS", "BAC", "MS", "WFC", "C"],
    "energy":     ["XOM", "CVX", "COP", "SLB", "OXY"],
    "healthcare": ["JNJ", "PFE", "MRK", "ABT", "UNH"],
    "defense":    ["LMT", "RTX", "NOC", "GD", "BA"],
    "crypto":     ["BTC-USD", "ETH-USD", "COIN", "MSTR"],
    "indices":    ["SPY", "QQQ", "IWM", "DIA", "GLD", "TLT"],
    "nse_india":  ["RELIANCE.NS", "TCS.NS", "INFY.NS", "HDFCBANK.NS",
                   "ICICIBANK.NS", "SBIN.NS", "ADANIENT.NS", "WIPRO.NS"],
    # Fix 6: EV & clean energy sector
    "ev_cleantech": ["TSLA", "RIVN", "LCID", "NIO", "XPEV", "LI", "CHPT", "BLNK", "ENPH"],
}

# Inverse mapping: ticker → sector
_TICKER_TO_SECTOR: Dict[str, str] = {}
for _sec, _tickers in _SECTOR_MEMBERS.items():
    for _t in _tickers:
        _TICKER_TO_SECTOR[_t] = _sec


def _get_sector(ticker: str) -> str:
    return _TICKER_TO_SECTOR.get(ticker.upper(), "other")


def _build_graph(tickers_mentioned: Set[str]) -> "nx.Graph":
    """Build entity graph from the tickers mentioned in this prediction."""
    if not _NX_AVAILABLE:
        return None

    G = nx.Graph()

    # Add nodes for all mentioned tickers + their sector peers
    all_nodes = set(tickers_mentioned)
    for t in list(tickers_mentioned):
        sector = _get_sector(t)
        if sector != "other":
            # Add top 3 sector peers for sentiment propagation
            peers = [p for p in _SECTOR_MEMBERS.get(sector, []) if p != t][:3]
            all_nodes.update(peers)

    for node in all_nodes:
        G.add_node(node, sector=_get_sector(node))

    # Add edges from correlation matrix
    for (t1, t2), weight in _CORRELATIONS.items():
        t1u, t2u = t1.upper(), t2.upper()
        if t1u in all_nodes and t2u in all_nodes:
            G.add_edge(t1u, t2u, weight=abs(weight), signed_weight=weight)

    # Add intra-sector edges (lower weight) for any sector where ≥2 members present
    for sector, members in _SECTOR_MEMBERS.items():
        present = [m for m in members if m.upper() in all_nodes]
        for i, a in enumerate(present):
            for b in present[i+1:]:
                if not G.has_edge(a.upper(), b.upper()):
                    G.add_edge(a.upper(), b.upper(), weight=0.35, signed_weight=0.35)

    return G


def propagate_sentiment(
    ticker: str,
    primary_sentiment: float,
    posts: List[Dict],
) -> Dict[str, float]:
    """
    Propagate primary sentiment across the entity graph.

    Args:
        ticker:            Primary ticker being predicted
        primary_sentiment: Sentiment score of the primary ticker ∈ [-1, 1]
        posts:             Enriched posts (used to find co-mentioned tickers)

    Returns:
        {ticker: propagated_sentiment_score}  — for all related tickers found
    """
    # Collect all tickers mentioned across posts
    mentioned: Set[str] = {ticker.upper()}
    for post in posts:
        ents = post.get("entities", {})
        for t in ents.get("tickers", []):
            if isinstance(t, str) and t:
                mentioned.add(t.upper())

    propagated: Dict[str, float] = {ticker.upper(): primary_sentiment}

    if _NX_AVAILABLE:
        G = _build_graph(mentioned)
        if G is None or len(G.nodes) == 0:
            return propagated

        source = ticker.upper()
        if source not in G:
            G.add_node(source, sector=_get_sector(source))

        # One-hop propagation
        for neighbor in G.neighbors(source):
            edge_data = G[source][neighbor]
            edge_weight    = edge_data.get("weight", 0.3)
            signed_weight  = edge_data.get("signed_weight", 0.3)
            # Propagate with sign: if correlation is negative, flip sentiment
            sign = 1.0 if signed_weight >= 0 else -1.0
            hop1_signal = primary_sentiment * sign * edge_weight * 0.4
            propagated[neighbor] = round(float(np.clip(hop1_signal, -1, 1)), 4)

            # Two-hop propagation (attenuated)
            for neighbor2 in G.neighbors(neighbor):
                if neighbor2 == source or neighbor2 in propagated:
                    continue
                e2 = G[neighbor][neighbor2]
                w2 = e2.get("weight", 0.3)
                s2 = e2.get("signed_weight", 0.3)
                sign2 = 1.0 if s2 >= 0 else -1.0
                hop2_signal = hop1_signal * sign2 * w2 * 0.4
                propagated[neighbor2] = round(float(np.clip(hop2_signal, -1, 1)), 4)

    else:
        # Fallback without networkx: use static correlation dict
        t_upper = ticker.upper()
        for (t1, t2), weight in _CORRELATIONS.items():
            t1u, t2u = t1.upper(), t2.upper()
            if t1u == t_upper:
                propagated[t2u] = round(float(np.clip(primary_sentiment * weight * 0.4, -1, 1)), 4)
            elif t2u == t_upper:
                propagated[t1u] = round(float(np.clip(primary_sentiment * weight * 0.4, -1, 1)), 4)

    # Filter out near-zero signals
    propagated = {t: s for t, s in propagated.items() if abs(s) > 0.02}
    return propagated



def propagate_sector_sentiment(
    ticker: str,
    sentiment_score: float,
    decay: float = 0.30,
) -> Dict[str, Dict]:
    """
    Fix 6: Propagate ticker sentiment across its full sector with a dampened signal.

    When a major driver (e.g., TSLA) has a strong sentiment, propagate
    a dampened signal (×decay) to all sector peers. This captures real-world
    sector rotation: TSLA earnings beat → positive drag on RIVN, NIO, etc.

    Args:
        ticker:          Primary ticker (upper-case, e.g. "TSLA")
        sentiment_score: Primary sentiment ∈ [-1, 1]
        decay:           Propagation strength (default 0.30 = 30% of primary signal)

    Returns:
        Dict keyed by sector name containing peer-level signals.
    """
    t_upper = ticker.upper()
    sector = _get_sector(t_upper)
    peers = [p for p in _SECTOR_MEMBERS.get(sector, []) if p.upper() != t_upper]

    # Direct correlation-based propagation for peers that have a defined edge
    peer_signals = {}
    for peer in peers:
        pair = (t_upper, peer.upper())
        pair_rev = (peer.upper(), t_upper)
        corr_weight = _CORRELATIONS.get(pair, _CORRELATIONS.get(pair_rev, None))
        if corr_weight is not None:
            # Use signed correlation to preserve directional relationship
            signal = float(np.clip(sentiment_score * corr_weight * decay, -1.0, 1.0))
        else:
            # Generic sector peer: flat decay
            signal = float(np.clip(sentiment_score * decay * 0.5, -1.0, 1.0))
        peer_signals[peer.upper()] = {
            "signal":    round(signal, 4),
            "direction": "BULLISH" if signal > 0.05 else ("BEARISH" if signal < -0.05 else "NEUTRAL"),
            "source":    t_upper,
            "decay_factor": round(decay, 2),
        }

    print(
        f"[EntityGraph] Sector propagation: {t_upper} ({sector}) "
        f"sent={sentiment_score:.3f} → {len(peer_signals)} peers"
    )
    return {
        "sector":       sector,
        "primary":      t_upper,
        "peer_signals": peer_signals,
    }


def get_cross_asset_signals(
    ticker: str,
    primary_sentiment: float,
    posts: List[Dict],
    top_n: int = 8,
) -> Dict:
    """
    Full cross-asset intelligence output for the predict response.

    Returns:
        {
            primary_ticker: str,
            sector: str,
            propagated_signals: [{ticker, signal, direction, strength}],
            sector_sentiment: float,
            sector_propagation: {sector, primary, peer_signals},  ← Fix 6
        }
    """
    propagated = propagate_sentiment(ticker, primary_sentiment, posts)

    # Sort by absolute signal strength, exclude primary ticker from output list
    related = [
        {
            "ticker":    t,
            "signal":    s,
            "direction": "BULLISH" if s > 0.05 else ("BEARISH" if s < -0.05 else "NEUTRAL"),
            "strength":  round(abs(s), 4),
        }
        for t, s in sorted(propagated.items(), key=lambda x: abs(x[1]), reverse=True)
        if t != ticker.upper()
    ][:top_n]

    # Sector-level aggregate sentiment
    t_sector = _get_sector(ticker)
    sector_members = _SECTOR_MEMBERS.get(t_sector, [])
    sector_signals = [propagated[m.upper()] for m in sector_members if m.upper() in propagated]
    sector_sentiment = round(float(np.mean(sector_signals)), 4) if sector_signals else 0.0

    # Fix 6: full sector propagation map (TSLA → EV peers, etc.)
    sector_prop = propagate_sector_sentiment(ticker.upper(), primary_sentiment)

    return {
        "primary_ticker":      ticker.upper(),
        "sector":              t_sector,
        "propagated_signals":  related,
        "sector_sentiment":    sector_sentiment,
        "graph_available":     _NX_AVAILABLE,
        "sector_propagation":  sector_prop,  # Fix 6
    }
