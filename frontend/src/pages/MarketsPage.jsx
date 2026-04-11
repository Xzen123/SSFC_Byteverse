import React, { useState, useEffect, useCallback } from "react";
import {
  TrendingUp, TrendingDown, RefreshCw, Minus,
  Activity, Globe2, AlertCircle, Loader2,
} from "lucide-react";
import { fetchQuotes, fetchMarketIndices } from "../services/api";

const WATCHLIST = [
  { ticker: "AAPL",  name: "Apple Inc.",         sector: "Technology" },
  { ticker: "MSFT",  name: "Microsoft Corp.",     sector: "Technology" },
  { ticker: "NVDA",  name: "Nvidia Corp.",        sector: "Technology" },
  { ticker: "GOOGL", name: "Alphabet Inc.",       sector: "Technology" },
  { ticker: "TSLA",  name: "Tesla Inc.",          sector: "Consumer"   },
  { ticker: "AMZN",  name: "Amazon.com Inc.",     sector: "Consumer"   },
  { ticker: "META",  name: "Meta Platforms",      sector: "Technology" },
  { ticker: "JPM",   name: "JPMorgan Chase",      sector: "Financials" },
  { ticker: "GS",    name: "Goldman Sachs",       sector: "Financials" },
  { ticker: "BA",    name: "Boeing Co.",          sector: "Defense"    },
  { ticker: "LMT",   name: "Lockheed Martin",     sector: "Defense"    },
  { ticker: "XOM",   name: "ExxonMobil Corp.",    sector: "Energy"     },
];

const SECTOR_COLORS = {
  Technology: "text-blue-400 bg-blue-400/10 border-blue-400/20",
  Consumer:   "text-amber-400 bg-amber-400/10 border-amber-400/20",
  Financials: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
  Defense:    "text-red-400 bg-red-400/10 border-red-400/20",
  Energy:     "text-orange-400 bg-orange-400/10 border-orange-400/20",
};

/** Draw a mini slope line from the price_history array */
function MiniSparkline({ history = [], change = 0 }) {
  const up = change >= 0;
  let points;

  if (history && history.length >= 2) {
    const closes = history.slice(-14).map((b) => b.close || b.price || 0).filter(Boolean);
    if (closes.length >= 2) {
      const min = Math.min(...closes);
      const max = Math.max(...closes);
      const range = max - min || 1;
      points = closes.map((c, i) => ({
        x: (i / (closes.length - 1)) * 80,
        y: 28 - ((c - min) / range) * 24,
      }));
    }
  }

  if (!points) {
    // Fallback: draw a sloped line based on change direction
    points = Array.from({ length: 10 }, (_, i) => ({
      x: (i / 9) * 80,
      y: 28 - (up ? 1 : -1) * (i / 9) * 18 - (Math.random() - 0.5) * 5,
    }));
  }

  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  return (
    <svg width="80" height="32" className="overflow-visible">
      <path d={d} fill="none" stroke={up ? "#34d399" : "#f87171"} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function TickerRow({ item, quote, idx }) {
  const change    = quote?.change     ?? null;
  const changePct = quote?.change_pct ?? null;
  const price     = quote?.current_price ?? null;
  const history   = quote?.price_history ?? [];
  const loading   = !quote && price === null;

  const up = change !== null ? change >= 0 : null;
  const sectorCls = SECTOR_COLORS[item.sector] || SECTOR_COLORS.Technology;

  return (
    <tr className="group animate-fade-in" style={{ animationDelay: `${idx * 0.04}s` }}>
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold text-white"
            style={{ background: "linear-gradient(135deg, #1e3a8a, #4c1d95)" }}
          >
            {item.ticker.slice(0, 2)}
          </div>
          <div>
            <p className="text-sm font-bold text-white font-mono">{item.ticker}</p>
            <p className="text-xs text-gray-500">{item.name}</p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <span className={`badge text-[10px] border ${sectorCls}`}>{item.sector}</span>
      </td>
      <td className="px-4 py-3 text-right">
        {loading ? (
          <Loader2 className="w-3 h-3 animate-spin text-gray-600 ml-auto" />
        ) : price !== null ? (
          <p className="text-sm font-bold font-mono text-white">
            ${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        ) : (
          <span className="text-xs text-gray-600">—</span>
        )}
      </td>
      <td className="px-4 py-3 text-right">
        {loading ? (
          <Loader2 className="w-3 h-3 animate-spin text-gray-600 ml-auto" />
        ) : change !== null ? (
          <div className={`font-mono text-xs font-semibold ${up ? "text-emerald-400" : "text-red-400"}`}>
            <p>{up ? "+" : ""}{change.toFixed(2)}</p>
            <p className="text-[10px]">({up ? "+" : ""}{changePct?.toFixed(2)}%)</p>
          </div>
        ) : (
          <span className="text-xs text-gray-600">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        <MiniSparkline history={history} change={change ?? 0} />
      </td>
      <td className="px-4 py-3 text-right">
        {up === null ? (
          <Loader2 className="w-3 h-3 animate-spin text-gray-600 ml-auto" />
        ) : (
          <div className="flex items-center justify-end gap-1">
            {up ? (
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-red-400" />
            )}
            <span className={`text-xs font-semibold ${up ? "text-emerald-400" : "text-red-400"}`}>
              {up ? "BULL" : "BEAR"}
            </span>
          </div>
        )}
      </td>
    </tr>
  );
}

function IndexCard({ idx }) {
  const up = idx.change_pct !== null ? idx.change_pct >= 0 : null;
  const isMoney = ["S&P 500", "NASDAQ", "DOW"].includes(idx.label);
  const isPct   = idx.label === "VIX" || idx.label === "10Y Bond";

  const formatValue = (v) => {
    if (v === null || v === undefined) return "—";
    if (isMoney)  return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (isPct)    return `${v.toFixed(3)}%`;
    return v.toFixed(2);
  };

  return (
    <div className="text-center">
      <p className="label">{idx.label}</p>
      {idx.loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-gray-600 mx-auto mt-1" />
      ) : (
        <>
          <p className="text-base font-bold font-mono text-white mt-1">{formatValue(idx.value)}</p>
          {up !== null && (
            <p className={`text-xs font-semibold ${up ? "text-emerald-400" : "text-red-400"}`}>
              {up ? "▲" : "▼"} {Math.abs(idx.change_pct ?? 0).toFixed(2)}%
            </p>
          )}
          {up === null && <p className="text-xs text-gray-600">—</p>}
        </>
      )}
    </div>
  );
}

export default function MarketsPage() {
  const [quotes,    setQuotes]    = useState({});
  const [indices,   setIndices]   = useState(
    [
      { label: "S&P 500",  loading: true },
      { label: "NASDAQ",   loading: true },
      { label: "DOW",      loading: true },
      { label: "VIX",      loading: true },
      { label: "10Y Bond", loading: true },
      { label: "DXY",      loading: true },
    ]
  );
  const [loadingWatchlist, setLoadingWatchlist] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshing,  setRefreshing]  = useState(false);

  const loadData = useCallback(async () => {
    setRefreshing(true);

    // ── Watchlist quotes ────────────────────────────────────────────────────
    try {
      const results = await fetchQuotes(WATCHLIST.map((w) => w.ticker));
      const map = {};
      results.forEach(({ ticker, data }) => {
        map[ticker] = data;
      });
      setQuotes(map);
    } catch (e) {
      /* keep existing */
    } finally {
      setLoadingWatchlist(false);
    }

    // ── Market indices ─────────────────────────────────────────────────────
    try {
      const idxData = await fetchMarketIndices();
      setIndices(idxData);
    } catch (e) {
      /* keep loading state — will show —  */
    }

    setLastUpdated(new Date());
    setRefreshing(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Derived stats from real quotes
  const quoteList  = Object.values(quotes);
  const bullCount  = quoteList.filter((q) => q?.change >= 0).length;
  const bearCount  = quoteList.filter((q) => q?.change < 0).length;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Live Markets</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            Real-time data via yfinance · {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : "Loading…"}
          </p>
        </div>
        <button onClick={loadData} className="btn-ghost text-sm" disabled={refreshing}>
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {/* Indices ticker bar */}
      <div className="card p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {indices.map((idx) => (
            <IndexCard key={idx.label} idx={idx} />
          ))}
        </div>
      </div>

      {/* Stats row — real-time from quotes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Tickers Tracked", value: WATCHLIST.length,                     delta: "Live yfinance",  color: "text-blue-400"    },
          { label: "Bullish Signals",  value: loadingWatchlist ? "…" : bullCount,   delta: loadingWatchlist ? "Loading" : `${Math.round(bullCount / WATCHLIST.length * 100)}% rate`, color: "text-emerald-400" },
          { label: "Bearish Signals",  value: loadingWatchlist ? "…" : bearCount,   delta: loadingWatchlist ? "Loading" : `${Math.round(bearCount / WATCHLIST.length * 100)}% rate`, color: "text-red-400"     },
          { label: "Data Source",      value: "yfinance",                           delta: "Free · no API key", color: "text-amber-400" },
        ].map((s, i) => (
          <div key={s.label} className={`stat-tile animate-fade-in stagger-${i + 1}`}>
            <p className="stat-label">{s.label}</p>
            <p className={`stat-value ${s.color}`}>{s.value}</p>
            <p className="stat-delta text-gray-500">{s.delta}</p>
          </div>
        ))}
      </div>

      {/* Watchlist table */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
          <div className="flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-blue-400" />
            <h3 className="font-semibold text-white">Watchlist</h3>
            <span className="badge badge-neutral text-[10px]">{WATCHLIST.length} tickers</span>
            {loadingWatchlist && (
              <Loader2 className="w-3 h-3 animate-spin text-blue-400" />
            )}
          </div>
          <p className="text-[10px] text-gray-600">
            {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : "Fetching live data…"}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="px-4 py-2">Ticker</th>
                <th className="px-4 py-2">Sector</th>
                <th className="px-4 py-2 text-right">Price</th>
                <th className="px-4 py-2 text-right">Change</th>
                <th className="px-4 py-2">Sparkline</th>
                <th className="px-4 py-2 text-right">Signal</th>
              </tr>
            </thead>
            <tbody>
              {WATCHLIST.map((item, i) => (
                <TickerRow
                  key={item.ticker}
                  item={item}
                  quote={quotes[item.ticker] || null}
                  idx={i}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data source note */}
      <div
        className="flex items-start gap-2 p-3 rounded-xl"
        style={{ background: "rgba(37,99,235,0.06)", border: "1px solid rgba(37,99,235,0.15)" }}
      >
        <Activity className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-blue-300/70">
          All prices fetched live from Yahoo Finance (yfinance) via the ML service.
          Data is delayed by ~15 minutes for US markets per Yahoo Finance policy.
          Run a full prediction on the Dashboard for deeper analysis with sentiment signals.
        </p>
      </div>
    </div>
  );
}
