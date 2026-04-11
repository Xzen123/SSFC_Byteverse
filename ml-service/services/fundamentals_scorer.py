"""
Fundamentals Scorer Service
Converts yfinance fundamental data into a -1.0 to +1.0 signal
that feeds into the XGBoost prediction model.
"""

from typing import Dict, Optional


# Sector-average P/E benchmarks (approximate)
_SECTOR_PE = {
    "Technology": 28.0,
    "Healthcare": 22.0,
    "Financial Services": 14.0,
    "Consumer Cyclical": 20.0,
    "Consumer Defensive": 18.0,
    "Energy": 12.0,
    "Industrials": 18.0,
    "Basic Materials": 15.0,
    "Real Estate": 20.0,
    "Utilities": 16.0,
    "Communication Services": 22.0,
    "N/A": 20.0,
}


def score_fundamentals(info: Dict) -> Dict:
    """
    Score fundamental data from yfinance stock info.

    Returns:
        {
            "score": float (-1.0 to +1.0),
            "breakdown": { individual signal scores },
            "signals": [ human-readable strings ],
            "data_quality": "rich" | "partial" | "minimal"
        }
    """
    signals = []
    scores = []

    sector = info.get("sector", "N/A")
    sector_pe = _SECTOR_PE.get(sector, 20.0)

    # ── P/E Ratio ──────────────────────────────────────────────────────────────
    pe_score = 0.0
    pe = info.get("pe_ratio") or info.get("trailingPE")
    forward_pe = info.get("forward_pe") or info.get("forwardPE")
    if pe and pe > 0:
        pe_score = _pe_signal(pe, sector_pe)
        signals.append(f"P/E {pe:.1f} vs sector avg {sector_pe:.1f} → {'undervalued' if pe_score > 0 else 'overvalued'}")
        scores.append(("pe", pe_score, 0.20))

    # ── Forward P/E vs Trailing (growth expectation) ───────────────────────────
    if forward_pe and pe and forward_pe > 0 and pe > 0:
        fwd_signal = 0.15 if forward_pe < pe else -0.1
        signals.append(f"Forward P/E {forward_pe:.1f} {'improving' if fwd_signal > 0 else 'worsening'} vs trailing {pe:.1f}")
        scores.append(("forward_pe", fwd_signal, 0.10))

    # ── Revenue / Earnings Growth ──────────────────────────────────────────────
    rev_growth = info.get("revenue_growth") or info.get("revenueGrowth")
    if rev_growth is not None:
        growth_score = float(min(0.5, max(-0.5, rev_growth * 2)))
        signals.append(f"Revenue growth {rev_growth * 100:.1f}% → {'strong' if growth_score > 0 else 'declining'}")
        scores.append(("revenue_growth", growth_score, 0.20))

    # ── Profit Margins ────────────────────────────────────────────────────────
    margins = info.get("profit_margins") or info.get("profitMargins")
    if margins is not None:
        margin_score = float(min(0.4, max(-0.4, (margins - 0.10) * 3)))
        signals.append(f"Profit margin {margins * 100:.1f}% → {'healthy' if margin_score > 0 else 'thin'}")
        scores.append(("margins", margin_score, 0.15))

    # ── Debt to Equity ─────────────────────────────────────────────────────────
    dte = info.get("debt_to_equity") or info.get("debtToEquity")
    if dte is not None:
        dte_score = -min(0.4, max(0.0, (dte - 100) / 200))  # negative signal for high debt
        signals.append(f"Debt/Equity {dte:.0f}% → {'manageable' if dte_score == 0 else 'elevated'}")
        scores.append(("debt_equity", dte_score, 0.15))

    # ── Beta (volatility amplifier — not a directional signal) ────────────────
    beta = info.get("beta")
    beta_val = float(beta) if beta is not None else 1.0

    # ── 52-Week Position ──────────────────────────────────────────────────────
    wk52_high = info.get("52w_high") or info.get("fiftyTwoWeekHigh")
    wk52_low = info.get("52w_low") or info.get("fiftyTwoWeekLow")
    current = info.get("current_price") or info.get("currentPrice")
    if wk52_high and wk52_low and current and wk52_high > wk52_low:
        position = (current - wk52_low) / (wk52_high - wk52_low)  # 0=at low, 1=at high
        # Contrarian: near 52w low = potential bounce (+), near high = overextended (-)
        pos_score = (0.5 - position) * 0.4
        signals.append(f"Price at {position * 100:.0f}% of 52w range → {'near low (contrarian buy)' if position < 0.3 else 'near high' if position > 0.8 else 'mid-range'}")
        scores.append(("52w_position", pos_score, 0.20))

    # ── Composite Score ────────────────────────────────────────────────────────
    if not scores:
        return {
            "score": 0.0,
            "beta": beta_val,
            "breakdown": {},
            "signals": ["No fundamental data available"],
            "data_quality": "minimal",
        }

    total_weight = sum(w for _, _, w in scores)
    composite = sum(s * w for _, s, w in scores) / total_weight
    composite = round(float(min(1.0, max(-1.0, composite))), 4)

    data_quality = "rich" if len(scores) >= 4 else "partial" if len(scores) >= 2 else "minimal"

    return {
        "score": composite,
        "beta": beta_val,
        "breakdown": {k: round(float(v), 4) for k, v, _ in scores},
        "signals": signals,
        "data_quality": data_quality,
    }


def _pe_signal(pe: float, sector_pe: float) -> float:
    """
    Signal from P/E ratio relative to sector average.
    Lower P/E than sector = undervalued = bullish.
    """
    ratio = pe / sector_pe
    if ratio < 0.7:
        return 0.4    # significantly undervalued
    elif ratio < 0.9:
        return 0.2    # slightly undervalued
    elif ratio < 1.1:
        return 0.0    # fair value
    elif ratio < 1.4:
        return -0.2   # slightly overvalued
    else:
        return -0.4   # significantly overvalued
