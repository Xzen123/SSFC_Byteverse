import React, { useState, useEffect } from "react";
import { Layers, RefreshCw, TrendingUp, TrendingDown, Minus, Loader2, AlertCircle } from "lucide-react";
import { fetchSectors } from "../services/api";

const RISK_COLORS = {
  CRITICAL: { bg: "rgba(220,38,38,0.12)",  border: "rgba(220,38,38,0.30)",  text: "text-red-400",     dot: "#dc2626" },
  HIGH:     { bg: "rgba(239,68,68,0.08)",   border: "rgba(239,68,68,0.25)",  text: "text-orange-400",  dot: "#f97316" },
  MEDIUM:   { bg: "rgba(245,158,11,0.08)",  border: "rgba(245,158,11,0.22)", text: "text-amber-400",   dot: "#f59e0b" },
  LOW:      { bg: "rgba(16,185,129,0.08)",  border: "rgba(16,185,129,0.20)", text: "text-emerald-400", dot: "#10b981" },
  NONE:     { bg: "rgba(107,114,128,0.06)", border: "rgba(107,114,128,0.15)",text: "text-gray-500",    dot: "#6b7280" },
};

const SECTOR_ICONS = {
  Technology:    "💻", Financials:   "🏦", Energy:      "⚡",
  Defense:       "🛡️",  Healthcare:   "🏥", Consumer:    "🛍️",
  Industrials:   "🏭", Materials:    "⛏️", Utilities:   "🔌",
  "Real Estate": "🏢", Communication:"📡",
};

function SciBar({ value }) {
  const pct = Math.abs((value ?? 0)) * 100;
  const pos = (value ?? 0) >= 0;
  return (
    <div className="flex items-center gap-2 flex-1">
      <div className="flex-1 flex items-center">
        <div className="w-1/2 flex justify-end h-2">
          {!pos && (
            <div className="h-2 rounded-l-full" style={{ width: `${pct}%`, background: "#ef4444" }} />
          )}
        </div>
        <div className="w-px h-4 bg-white/10 mx-0.5" />
        <div className="w-1/2 h-2">
          {pos && (
            <div className="h-2 rounded-r-full" style={{ width: `${pct}%`, background: "#10b981" }} />
          )}
        </div>
      </div>
      <span className={`text-xs font-mono w-12 text-right ${pos ? "text-emerald-400" : "text-red-400"}`}>
        {pos ? "+" : ""}{(value ?? 0).toFixed(2)}
      </span>
    </div>
  );
}

export default function SectorsPage() {
  const [sectors,  setSectors]  = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState(null);
  const [sortKey,  setSortKey]  = useState("sentiment_score");
  const [sortDir,  setSortDir]  = useState(-1);
  const [filter,   setFilter]   = useState("ALL");

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSectors();
      // API returns { sectors: [...] } OR raw array
      const arr = Array.isArray(data)
        ? data
        : Array.isArray(data?.sectors)
          ? data.sectors
          : [];
      setSectors(arr);
    } catch (e) {
      setError(e.message || "Failed to load sector data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  const sort = (key) => {
    if (sortKey === key) setSortDir((d) => d * -1);
    else { setSortKey(key); setSortDir(-1); }
  };

  const filtered = [...sectors]
    .filter((s) => filter === "ALL" || s.prediction === filter)
    .sort((a, b) => sortDir * (parseFloat(a[sortKey] ?? 0) - parseFloat(b[sortKey] ?? 0)));

  const SortBtn = ({ col, label }) => (
    <button onClick={() => sort(col)} className="flex items-center gap-1 hover:text-white transition-colors">
      {label}
      {sortKey === col && <span className="text-blue-400">{sortDir > 0 ? "↑" : "↓"}</span>}
    </button>
  );

  const BULL = sectors.filter((s) => s.prediction === "BULLISH").length;
  const BEAR = sectors.filter((s) => s.prediction === "BEARISH").length;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Sector Intelligence</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            SSFC sentiment-weighted geopolitical impact by industry sector · Live ML data
          </p>
        </div>
        <button onClick={refresh} className="btn-ghost text-sm" disabled={loading}>
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="card p-4 border-red-500/20 flex items-center gap-3 text-red-400">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold">Failed to fetch sector data</p>
            <p className="text-xs opacity-70">{error}</p>
          </div>
          <button
            onClick={refresh}
            className="ml-auto text-xs text-red-400/70 hover:text-red-300 underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && sectors.length === 0 && (
        <div className="card p-8 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-400 mx-auto mb-3" />
          <p className="text-gray-400 text-sm">Fetching live sector analysis from ML service…</p>
          <p className="text-gray-600 text-xs mt-1">This may take 20–30 seconds on first load</p>
        </div>
      )}

      {/* Summary tiles */}
      {sectors.length > 0 && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Total Sectors", value: sectors.length, color: "text-white"       },
              { label: "Bullish",       value: BULL,           color: "text-emerald-400" },
              { label: "Bearish",       value: BEAR,           color: "text-red-400"     },
              { label: "Critical Risk", value: sectors.filter((s) => s.risk_level === "CRITICAL").length, color: "text-red-500" },
            ].map((s, i) => (
              <div key={s.label} className={`stat-tile animate-fade-in stagger-${i + 1}`}>
                <p className="stat-label">{s.label}</p>
                <p className={`stat-value ${s.color}`}>{s.value}</p>
              </div>
            ))}
          </div>

          {/* Horizontal bar chart */}
          <div className="card p-5">
            <h3 className="font-semibold text-white mb-4">Sector Sentiment Overview</h3>
            <div className="space-y-2">
              {[...sectors]
                .sort((a, b) => b.sentiment_score - a.sentiment_score)
                .map((s) => {
                  const c = RISK_COLORS[s.risk_level] || RISK_COLORS.NONE;
                  return (
                    <div key={s.name} className="flex items-center gap-3">
                      <span className="text-base">{SECTOR_ICONS[s.name] || "📊"}</span>
                      <span className="text-xs text-gray-300 w-28 flex-shrink-0">{s.name}</span>
                      <SciBar value={s.sentiment_score} />
                      <span
                        className="badge text-[10px] border flex-shrink-0"
                        style={{ background: c.bg, borderColor: c.border }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: c.dot }} />
                        <span className={c.text}>{s.risk_level}</span>
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Filter + Table */}
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/5">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-400" />
                <h3 className="font-semibold text-white">Sector Table</h3>
                <span className="badge badge-neutral text-[10px]">{filtered.length} shown</span>
              </div>
              <div className="flex gap-1">
                {["ALL", "BULLISH", "BEARISH", "NEUTRAL"].map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                      filter === f
                        ? "bg-blue-600/30 text-blue-300 border border-blue-500/30"
                        : "text-gray-500 hover:text-gray-300"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="px-4 py-2">Sector</th>
                    <th className="px-4 py-2"><SortBtn col="sentiment_score" label="Sentiment" /></th>
                    <th className="px-4 py-2"><SortBtn col="risk_level" label="Risk" /></th>
                    <th className="px-4 py-2">Prediction</th>
                    <th className="px-4 py-2 text-right"><SortBtn col="articles" label="Articles" /></th>
                    <th className="px-4 py-2 text-right"><SortBtn col="beta" label="β (Beta)" /></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s, i) => {
                    const riskColor = RISK_COLORS[s.risk_level] || RISK_COLORS.NONE;
                    const predColor = s.prediction === "BULLISH" ? "text-emerald-400"
                                    : s.prediction === "BEARISH" ? "text-red-400"
                                    : "text-amber-400";
                    const PredIcon  = s.prediction === "BULLISH" ? TrendingUp
                                    : s.prediction === "BEARISH" ? TrendingDown
                                    : Minus;
                    return (
                      <tr key={s.name} className="animate-fade-in" style={{ animationDelay: `${i * 0.04}s` }}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="text-base">{SECTOR_ICONS[s.name] || "📊"}</span>
                            <span className="text-sm text-white">{s.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 w-36">
                            <div className="progress-track flex-1">
                              <div
                                className="progress-fill h-full"
                                style={{
                                  width: `${Math.abs(s.sentiment_score) * 100}%`,
                                  background: s.sentiment_score >= 0
                                    ? "linear-gradient(90deg, #059669, #34d399)"
                                    : "linear-gradient(90deg, #dc2626, #f87171)",
                                }}
                              />
                            </div>
                            <span className={`text-xs font-mono w-10 text-right ${
                              s.sentiment_score >= 0 ? "text-emerald-400" : "text-red-400"
                            }`}>
                              {s.sentiment_score >= 0 ? "+" : ""}{s.sentiment_score.toFixed(2)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className="badge text-[10px] border"
                            style={{ background: riskColor.bg, borderColor: riskColor.border }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: riskColor.dot }} />
                            <span className={riskColor.text}>{s.risk_level}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className={`flex items-center gap-1.5 ${predColor}`}>
                            <PredIcon className="w-3.5 h-3.5" />
                            <span className="text-xs font-semibold">{s.prediction}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="font-mono text-white">{s.articles ?? "—"}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className={`font-mono ${(s.beta ?? 1) > 1 ? "text-amber-400" : "text-blue-400"}`}>
                            {s.beta?.toFixed(2) ?? "N/A"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
