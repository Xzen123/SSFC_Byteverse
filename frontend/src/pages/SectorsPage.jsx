import React, { useState, useEffect, useMemo, useCallback } from "react";
import { RefreshCw, TrendingUp, TrendingDown, Minus, ArrowUpDown } from "lucide-react";
import { fetchSectors } from "../services/api";
import { Card, CardHeader, CardBody } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { LoadingState, EmptyState, ErrorBanner } from "../components/ui/StatusState";

const RISK_TONE = {
  CRITICAL: "negative",
  HIGH: "negative",
  MEDIUM: "warning",
  LOW: "positive",
};

const RISK_RANK = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

const FILTER_OPTIONS = [
  { id: "ALL", label: "All" },
  { id: "UP", label: "Bullish" },
  { id: "DOWN", label: "Bearish" },
  { id: "STABLE", label: "Stable" },
];

function SentimentMeter({ value = 0 }) {
  const safeVal = Number(value) || 0;
  const pct = Math.min(100, Math.abs(safeVal) * 100);
  const pos = safeVal >= 0;

  return (
    <div className="flex items-center gap-3">
      <div className="w-28 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
        <div
          className={`h-full rounded-full ${pos ? "bg-emerald-500" : "bg-red-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        className={`text-xs font-mono tabular-nums w-12 text-right ${
          pos ? "text-emerald-400" : "text-red-400"
        }`}
      >
        {pos ? "+" : ""}
        {safeVal.toFixed(2)}
      </span>
    </div>
  );
}

export default function SectorsPage() {
  const [sectors, setSectors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sortKey, setSortKey] = useState("sentiment_score");
  const [sortDir, setSortDir] = useState("descending");
  const [filter, setFilter] = useState("ALL");

  const refresh = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSectors(force);
      const arr = Array.isArray(data)
        ? data
        : Array.isArray(data?.sectors)
        ? data.sectors
        : [];
      setSectors(arr);
    } catch (err) {
      setError(err.message || "Failed to load sector predictions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh(false);
  }, [refresh]);

  const toggleSort = (col) => {
    if (sortKey === col) {
      setSortDir((d) => (d === "ascending" ? "descending" : "ascending"));
    } else {
      setSortKey(col);
      setSortDir("descending");
    }
  };

  const filtered = useMemo(() => {
    const dir = sortDir === "ascending" ? 1 : -1;
    return sectors
      .filter((s) => filter === "ALL" || s.trend === filter)
      .slice()
      .sort((a, b) => {
        if (sortKey === "sector") {
          return dir * String(a.sector || "").localeCompare(String(b.sector || ""));
        }
        if (sortKey === "risk_level") {
          return dir * ((RISK_RANK[a.risk_level] || 0) - (RISK_RANK[b.risk_level] || 0));
        }
        const av = Number(a[sortKey] ?? 0);
        const bv = Number(b[sortKey] ?? 0);
        return dir * (av - bv);
      });
  }, [sectors, filter, sortKey, sortDir]);

  const bullCount = sectors.filter((s) => s.trend === "UP").length;
  const bearCount = sectors.filter((s) => s.trend === "DOWN").length;
  const highRiskCount = sectors.filter((s) => s.risk_level === "CRITICAL" || s.risk_level === "HIGH").length;

  const renderSortHeader = (col, label, alignRight = false) => {
    const isActive = sortKey === col;
    return (
      <th
        scope="col"
        aria-sort={isActive ? sortDir : undefined}
        className={`px-4 py-3 ${alignRight ? "text-right" : "text-left"}`}
      >
        <button
          type="button"
          onClick={() => toggleSort(col)}
          className={`inline-flex items-center gap-1 text-xs font-medium transition-colors ${
            isActive ? "text-neutral-100" : "text-neutral-400 hover:text-neutral-200"
          }`}
        >
          <span>{label}</span>
          <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
        </button>
      </th>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-100 tracking-tight">Sector Intelligence</h1>
          <p className="text-sm text-neutral-400 mt-1">
            24-hour sector projections weighted by live news sentiment and geopolitical triggers.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => refresh(true)} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      <ErrorBanner message={error} onRetry={() => refresh(true)} />

      {loading && sectors.length === 0 ? (
        <LoadingState
          message="Fetching live sector analysis..."
          detail="Aggregating Google News RSS and GDELT sentiment across sectors."
        />
      ) : sectors.length === 0 ? (
        <EmptyState
          title="No sector data available"
          description="Could not retrieve sector projections from the ML service."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <p className="text-xs text-neutral-400">Sectors Tracked</p>
              <p className="text-xl font-semibold font-mono text-neutral-100 mt-1">{sectors.length}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-neutral-400">Bullish (24h)</p>
              <p className="text-xl font-semibold font-mono text-emerald-400 mt-1">{bullCount}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-neutral-400">Bearish (24h)</p>
              <p className="text-xl font-semibold font-mono text-red-400 mt-1">{bearCount}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-neutral-400">High / Critical Risk</p>
              <p className="text-xl font-semibold font-mono text-amber-400 mt-1">{highRiskCount}</p>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader
              title="Sector Projections"
              subtitle={`${filtered.length} shown`}
              action={
                <div className="flex items-center gap-1">
                  {FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilter(opt.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        filter === opt.id
                          ? "bg-neutral-800 text-neutral-100 border border-neutral-700"
                          : "text-neutral-400 hover:text-neutral-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              }
            />

            <div
              tabIndex={0}
              role="region"
              aria-labelledby="sectors-table-caption"
              className="overflow-x-auto"
            >
              <table className="w-full text-left border-collapse min-w-[760px]">
                <caption id="sectors-table-caption" className="sr-only">
                  Live sector sentiment and 1h, 4h, and 24h directional forecasts
                </caption>
                <thead>
                  <tr className="border-b border-neutral-800 text-xs font-medium text-neutral-400">
                    {renderSortHeader("sector", "Sector")}
                    {renderSortHeader("sentiment_score", "Sentiment")}
                    <th scope="col" className="px-4 py-3 text-right">1h</th>
                    <th scope="col" className="px-4 py-3 text-right">4h</th>
                    <th scope="col" className="px-4 py-3 text-right">24h</th>
                    {renderSortHeader("conf", "Conf.", true)}
                    {renderSortHeader("risk_level", "Risk")}
                    <th scope="col" className="px-4 py-3">Trend</th>
                    {renderSortHeader("posts_analyzed", "Posts", true)}
                    {renderSortHeader("beta", "Beta", true)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/80 text-sm">
                  {filtered.map((s) => {
                    const trend = s.trend || "STABLE";
                    const TrendIcon =
                      trend === "UP" ? TrendingUp : trend === "DOWN" ? TrendingDown : Minus;
                    const trendTone =
                      trend === "UP" ? "positive" : trend === "DOWN" ? "negative" : "warning";
                    const risk = s.risk_level || "LOW";

                    return (
                      <tr key={s.sector} className="hover:bg-neutral-800/30 transition-colors">
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-neutral-100">{s.sector}</p>
                          {Array.isArray(s.tickers) && s.tickers.length > 0 && (
                            <p className="text-xs font-mono text-neutral-500 mt-0.5">
                              {s.tickers.join(", ")}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <SentimentMeter value={s.sentiment_score ?? 0} />
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs text-neutral-300">
                          {s["1h"] || "—"}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs text-neutral-300">
                          {s["4h"] || "—"}
                        </td>
                        <td
                          className={`px-4 py-3.5 text-right font-mono text-xs font-semibold ${
                            s["24h"]?.startsWith("+")
                              ? "text-emerald-400"
                              : s["24h"]?.startsWith("-")
                              ? "text-red-400"
                              : "text-neutral-300"
                          }`}
                        >
                          {s["24h"] || "—"}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs text-neutral-200">
                          {s.conf !== undefined ? `${s.conf}%` : "—"}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge tone={RISK_TONE[risk] || "neutral"}>{risk}</Badge>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge tone={trendTone}>
                            <TrendIcon className="w-3 h-3" aria-hidden="true" />
                            {trend}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs text-neutral-300">
                          {s.posts_analyzed ?? 0}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs text-neutral-300">
                          {s.beta !== undefined ? Number(s.beta).toFixed(2) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
