import React, { useState, useEffect, useCallback, useRef } from "react";
import { TrendingUp, TrendingDown, Minus, RefreshCw } from "lucide-react";
import { fetchQuotes, fetchMarketIndices } from "../services/api";
import { getCurrency, getSymbol } from "../utils/currency";
import { Card, CardHeader } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { ErrorBanner } from "../components/ui/StatusState";

const WATCHLIST = [
  { ticker: "AAPL",  name: "Apple Inc.",      sector: "Technology" },
  { ticker: "MSFT",  name: "Microsoft Corp.", sector: "Technology" },
  { ticker: "NVDA",  name: "NVIDIA Corp.",    sector: "Technology" },
  { ticker: "GOOGL", name: "Alphabet Inc.",   sector: "Technology" },
  { ticker: "TSLA",  name: "Tesla Inc.",      sector: "Consumer" },
  { ticker: "AMZN",  name: "Amazon.com Inc.", sector: "Consumer" },
  { ticker: "META",  name: "Meta Platforms",  sector: "Technology" },
  { ticker: "JPM",   name: "JPMorgan Chase",  sector: "Financials" },
  { ticker: "GS",    name: "Goldman Sachs",   sector: "Financials" },
  { ticker: "BA",    name: "Boeing Co.",      sector: "Defense" },
  { ticker: "LMT",   name: "Lockheed Martin", sector: "Defense" },
  { ticker: "XOM",   name: "ExxonMobil Corp.",sector: "Energy" },
];

function MiniSparkline({ history = [], change = 0 }) {
  const up = change >= 0;
  let points = null;

  if (history.length >= 2) {
    const closes = history
      .slice(-14)
      .map((b) => b.close ?? b.price ?? 0)
      .filter(Boolean);
    if (closes.length >= 2) {
      const min = Math.min(...closes);
      const max = Math.max(...closes);
      const range = max - min || 1;
      points = closes.map((c, i) => ({
        x: (i / (closes.length - 1)) * 76,
        y: 24 - ((c - min) / range) * 20,
      }));
    }
  }

  if (!points) {
    return <span className="text-xs text-neutral-500 font-mono">—</span>;
  }

  const d = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  return (
    <svg width="76" height="28" aria-hidden="true" className="overflow-visible">
      <path
        d={d}
        fill="none"
        stroke={up ? "#34d399" : "#f87171"}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function formatIndexValue(idx) {
  const v = idx.value;
  if (v === null || v === undefined) return "—";
  if (["S&P 500", "NASDAQ", "DOW"].includes(idx.label)) {
    return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (idx.label === "VIX" || idx.label === "10Y Bond") {
    return `${v.toFixed(2)}%`;
  }
  return v.toFixed(2);
}

export default function MarketsPage() {
  const [quotes, setQuotes] = useState({});
  const [indices, setIndices] = useState([
    { label: "S&P 500", loading: true },
    { label: "NASDAQ", loading: true },
    { label: "DOW", loading: true },
    { label: "VIX", loading: true },
    { label: "10Y Bond", loading: true },
    { label: "DXY", loading: true },
  ]);
  const [loadingWatchlist, setLoadingWatchlist] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const requestSeqRef = useRef(0);

  const loadData = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setRefreshing(true);
    setError(null);

    try {
      const [quoteResults, idxData] = await Promise.all([
        fetchQuotes(WATCHLIST.map((w) => w.ticker)),
        fetchMarketIndices(),
      ]);

      if (seq !== requestSeqRef.current) return;

      const map = {};
      quoteResults.forEach(({ ticker, data }) => {
        if (data) map[ticker] = data;
      });
      setQuotes((prev) => ({ ...prev, ...map }));
      if (Array.isArray(idxData) && idxData.length > 0) {
        setIndices((prev) =>
          idxData.map((item, i) =>
            item.value === null && prev[i] && prev[i].value != null ? prev[i] : item
          )
        );
      }
      setLastUpdated(new Date());
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err.message || "Failed to load market quotes");
    } finally {
      if (seq === requestSeqRef.current) {
        setLoadingWatchlist(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const quoteList = Object.values(quotes);
  const bullCount = quoteList.filter((q) => (q?.change ?? 0) > 0).length;
  const bearCount = quoteList.filter((q) => (q?.change ?? 0) < 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-100 tracking-tight">Live Markets</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Watchlist and benchmark indices via yfinance
            {lastUpdated ? ` · Updated ${lastUpdated.toLocaleTimeString()}` : ""}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadData} disabled={refreshing}>
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
          {refreshing ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      {/* Benchmark indices */}
      <Card className="p-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6">
          {indices.map((idx) => {
            const pct = idx.change_pct;
            const up = pct !== null && pct !== undefined ? pct >= 0 : null;
            return (
              <div key={idx.label} className="space-y-1">
                <p className="text-xs font-medium text-neutral-400">{idx.label}</p>
                {idx.loading ? (
                  <div className="h-6 w-20 bg-neutral-800 rounded animate-pulse" />
                ) : (
                  <>
                    <p className="text-base font-semibold font-mono text-neutral-100 tabular-nums">
                      {formatIndexValue(idx)}
                    </p>
                    {up !== null ? (
                      <p className={`text-xs font-mono ${up ? "text-emerald-400" : "text-red-400"}`}>
                        {up ? "+" : ""}
                        {pct.toFixed(2)}%
                      </p>
                    ) : (
                      <p className="text-xs text-neutral-500">—</p>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-xs text-neutral-400">Tracked Symbols</p>
          <p className="text-xl font-semibold font-mono text-neutral-100 mt-1">{WATCHLIST.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-neutral-400">Advancing</p>
          <p className="text-xl font-semibold font-mono text-emerald-400 mt-1">
            {loadingWatchlist ? "—" : bullCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-neutral-400">Declining</p>
          <p className="text-xl font-semibold font-mono text-red-400 mt-1">
            {loadingWatchlist ? "—" : bearCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-neutral-400">Market Feed</p>
          <p className="text-xl font-semibold font-mono text-neutral-200 mt-1">yfinance</p>
        </Card>
      </div>

      {/* Watchlist table */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Watchlist"
          subtitle={`${WATCHLIST.length} symbols`}
        />
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="watchlist-caption"
          className="overflow-x-auto"
        >
          <table className="w-full text-left border-collapse min-w-[640px]">
            <caption id="watchlist-caption" className="sr-only">
              Tracked equities watchlist with live prices and trend
            </caption>
            <thead>
              <tr className="border-b border-neutral-800 text-xs font-medium text-neutral-400">
                <th scope="col" className="px-6 py-3">Symbol</th>
                <th scope="col" className="px-4 py-3">Sector</th>
                <th scope="col" className="px-4 py-3 text-right">Price</th>
                <th scope="col" className="px-4 py-3 text-right">Change</th>
                <th scope="col" className="px-4 py-3">Trend</th>
                <th scope="col" className="px-6 py-3 text-right">Direction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80 text-sm">
              {WATCHLIST.map((item) => {
                const quote = quotes[item.ticker];
                const price = quote?.current_price ?? null;
                const change = quote?.change ?? null;
                const changePct = quote?.change_pct ?? null;
                const sym = getSymbol(getCurrency(quote || { ticker: item.ticker }));
                const up = change !== null ? change > 0 : null;
                const down = change !== null ? change < 0 : null;

                return (
                  <tr key={item.ticker} className="hover:bg-neutral-800/30 transition-colors">
                    <td className="px-6 py-3.5">
                      <p className="font-mono font-semibold text-neutral-100">{item.ticker}</p>
                      <p className="text-xs text-neutral-400">{item.name}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone="neutral">{item.sector}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-neutral-100">
                      {loadingWatchlist ? (
                        <span className="text-neutral-500">...</span>
                      ) : price !== null ? (
                        `${sym}${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {change !== null ? (
                        <span className={up ? "text-emerald-400" : down ? "text-red-400" : "text-neutral-300"}>
                          {change >= 0 ? "+" : ""}
                          {change.toFixed(2)} ({changePct >= 0 ? "+" : ""}
                          {(changePct ?? 0).toFixed(2)}%)
                        </span>
                      ) : (
                        <span className="text-neutral-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <MiniSparkline history={quote?.price_history || []} change={change ?? 0} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {change === null ? (
                        <span className="text-xs text-neutral-500">—</span>
                      ) : up ? (
                        <Badge tone="positive">
                          <TrendingUp className="w-3 h-3" aria-hidden="true" />
                          Up
                        </Badge>
                      ) : down ? (
                        <Badge tone="negative">
                          <TrendingDown className="w-3 h-3" aria-hidden="true" />
                          Down
                        </Badge>
                      ) : (
                        <Badge tone="neutral">
                          <Minus className="w-3 h-3" aria-hidden="true" />
                          Flat
                        </Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
