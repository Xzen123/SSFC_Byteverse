import React, { useState } from "react";
import { BarChart3, Link2, Brain, Zap, AlertCircle, ChevronDown, ChevronRight } from "lucide-react";
import { runPrediction } from "../services/api";

/* ── SHAP Feature Importance Bar ── */
function ShapBar({ feature, value, max }) {
  const pct = Math.abs(value / (max || 1)) * 100;
  const pos = value >= 0;
  return (
    <div className="flex items-center gap-3 py-1.5">
      <p className="text-xs text-gray-400 w-36 flex-shrink-0 truncate">{feature}</p>
      <div className="flex-1 flex items-center gap-2">
        {/* Negative side */}
        <div className="w-1/2 flex justify-end">
          {!pos && (
            <div
              className="h-4 rounded-l-full"
              style={{
                width: `${pct}%`,
                background: "linear-gradient(90deg, #dc2626, #f87171)",
              }}
            />
          )}
        </div>
        {/* Center line */}
        <div className="w-px h-5 bg-white/10" />
        {/* Positive side */}
        <div className="w-1/2">
          {pos && (
            <div
              className="h-4 rounded-r-full"
              style={{
                width: `${pct}%`,
                background: "linear-gradient(90deg, #34d399, #059669)",
              }}
            />
          )}
        </div>
      </div>
      <p className={`text-xs font-mono w-14 text-right flex-shrink-0 ${pos ? "text-emerald-400" : "text-red-400"}`}>
        {pos ? "+" : ""}{value.toFixed(3)}
      </p>
    </div>
  );
}

/* ── Causality Timeline — built from real prediction data ── */
function CausalityTimeline({ result }) {
  if (!result) {
    return (
      <div className="text-center py-8">
        <p className="text-gray-500 text-sm">Run an analysis above to see the real Granger causality timeline.</p>
        <p className="text-gray-600 text-xs mt-1">Enter a ticker and click Analyze.</p>
      </div>
    );
  }

  const posts    = result.scored_posts || [];
  const causality = result.causality   || {};
  const lag       = causality.lag_hours ?? 1;
  const direction = causality.causal_direction || "NEUTRAL";
  const score     = causality.causality_score  || 0;
  const sig       = causality.significant      || false;

  // Build timeline entries from top-scored posts (use sentiment composite_score)
  const sorted = [...posts]
    .filter((p) => Math.abs(p.sentiment?.composite_score ?? 0) > 0.01)
    .sort((a, b) => Math.abs(b.sentiment?.composite_score ?? 0) - Math.abs(a.sentiment?.composite_score ?? 0))
    .slice(0, 8);

  if (sorted.length === 0) {
    return (
      <div className="space-y-3">
        <div
          className="p-4 rounded-xl text-sm"
          style={{ background: "rgba(37,99,235,0.08)", border: "1px solid rgba(37,99,235,0.20)" }}
        >
          <p className="text-blue-300 font-semibold mb-1">Causality Summary</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ["Score",     `${(score * 100).toFixed(0)}%`],
              ["Lag",       `${lag}h`],
              ["Direction", direction],
              ["Sig.",      sig ? "Yes ✓" : "No ✗"],
            ].map(([k, v]) => (
              <div key={k}>
                <p className="text-[10px] text-gray-500 uppercase">{k}</p>
                <p className={`text-sm font-mono font-bold ${sig ? "text-emerald-400" : "text-gray-400"}`}>{v}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="text-gray-600 text-xs text-center">No scored posts with causal signal found for this run.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 relative">
      {/* Causality stats header */}
      <div
        className="p-3 rounded-xl mb-4"
        style={{
          background: sig ? "rgba(52,211,153,0.06)" : "rgba(107,114,128,0.06)",
          border:     sig ? "1px solid rgba(52,211,153,0.18)" : "1px solid rgba(107,114,128,0.15)",
        }}
      >
        <div className="flex flex-wrap gap-4">
          {[
            ["Causality Score", `${(score * 100).toFixed(0)}%`, sig ? "text-emerald-400" : "text-gray-400"],
            ["Lag",             `${lag}h`,                       "text-blue-400"],
            ["Direction",       direction,                         direction === "POSITIVE" ? "text-emerald-400" : direction === "NEGATIVE" ? "text-red-400" : "text-amber-400"],
            ["Significant",     sig ? "Yes ✓" : "No ✗",         sig ? "text-emerald-400" : "text-red-400"],
          ].map(([label, value, cls]) => (
            <div key={label}>
              <p className="text-[10px] text-gray-500 uppercase tracking-wider">{label}</p>
              <p className={`text-sm font-mono font-bold ${cls}`}>{value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Vertical line */}
      <div className="absolute left-[68px] top-[80px] bottom-0 w-px bg-white/5" />

      {/* Posts */}
      {sorted.map((post, i) => {
        const impact  = post.sentiment?.composite_score ?? 0;
        const isPos   = impact >= 0;
        const ts      = post.published_at || post.timestamp || "";
        let timeLabel = "—";
        try {
          const d = new Date(ts);
          if (!isNaN(d)) timeLabel = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        } catch { /* */ }

        return (
          <div key={i} className="flex items-start gap-4 animate-fade-in" style={{ animationDelay: `${i * 0.06}s` }}>
            <p className="text-[10px] text-gray-500 font-mono w-12 text-right flex-shrink-0 pt-1">{timeLabel}</p>
            <div className="relative z-10 mt-1.5 flex-shrink-0">
              <div
                className="w-3 h-3 rounded-full border-2"
                style={{
                  background:   isPos ? "rgba(52,211,153,0.8)"  : "rgba(248,113,113,0.8)",
                  borderColor:  isPos ? "#34d399"               : "#f87171",
                  boxShadow:   `0 0 8px ${isPos ? "rgba(52,211,153,0.5)" : "rgba(248,113,113,0.5)"}`,
                }}
              />
            </div>
            <div className="flex-1 pb-3 border-b border-white/[0.03]">
              <p className="text-sm text-white line-clamp-2">{post.text?.slice(0, 140)}</p>
              <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                <span className="text-[10px] text-gray-500">{post.source || post.platform}</span>
                <span className="text-[10px] text-blue-400">lag {lag}h</span>
                <span className={`text-[10px] font-mono font-semibold ${isPos ? "text-emerald-400" : "text-red-400"}`}>
                  {isPos ? "+" : ""}{(impact * 100).toFixed(1)}%
                </span>
                <span className="text-[10px] font-mono text-gray-600">
                  cred: {((post.credibility_hint ?? post.credibility ?? 0) * 100).toFixed(0)}%
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── Accordion Section ── */
function Accordion({ title, icon: Icon, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="card overflow-hidden">
      <button
        className="w-full flex items-center gap-3 px-5 py-4 text-left hover:bg-white/[0.02] transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <Icon className="w-4 h-4 text-blue-400 flex-shrink-0" />
        <span className="font-semibold text-white flex-1">{title}</span>
        {open ? <ChevronDown className="w-4 h-4 text-gray-500" /> : <ChevronRight className="w-4 h-4 text-gray-500" />}
      </button>
      {open && (
        <div className="px-5 pb-5 border-t border-white/5 pt-4 animate-fade-in">
          {children}
        </div>
      )}
    </div>
  );
}

// MOCK_SHAP removed — Analytics page only shows live data from the prediction pipeline.

/* Pretty-print snake_case feature names */
function humanize(name) {
  return name
    .replace(/_/g, " ")
    .replace(/\b(rsi|macd|atr|adx|ma)\b/gi, s => s.toUpperCase())
    .replace(/\b\w/g, c => c.toUpperCase());
}

/* Convert API shap object {feature: value} → sorted [{feature, value}] array */
function parseShapValues(shapObj) {
  if (!shapObj || typeof shapObj !== "object") return [];
  return Object.entries(shapObj)
    .map(([feature, value]) => ({ feature: humanize(feature), value: Number(value) }))
    .filter(s => Math.abs(s.value) > 1e-6)          // drop truly-zero entries
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 12);                                   // top 12 by |SHAP|
}

export default function AnalyticsPage() {
  const [ticker, setTicker] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [timeframe, setTimeframe] = useState("1h");

  const run = async () => {
    if (!ticker.trim()) return;
    setRunning(true); setError(null); setResult(null);
    try {
      const r = await runPrediction(ticker.trim().toUpperCase());
      setResult(r);
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  };

  // ── SHAP data path ──────────────────────────────────────────────────────────────────────────────
  // API response: result.predictions[tf].shap.shap_values = { feature: value, ... }
  // We convert to [{feature, value}] sorted by |SHAP| descending. No dummy data shown.
  const liveShapObj = result?.predictions?.[timeframe]?.shap?.shap_values;
  const shap = liveShapObj ? parseShapValues(liveShapObj) : [];
  const isLive = Boolean(liveShapObj);
  const maxShap = shap.length ? Math.max(...shap.map(s => Math.abs(s.value))) : 1;

  return (
    <div className="section-gap animate-fade-in">
      {/* Header */}
      <div className="page-header flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1>Deep Analytics</h1>
          <p>SHAP feature importance · Granger causality timeline · Model internals</p>
        </div>
        <div className="flex items-center gap-3">
          <input
            className="input-field w-40"
            placeholder="Ticker (TSLA)"
            value={ticker}
            onChange={e => setTicker(e.target.value.toUpperCase())}
            onKeyDown={e => e.key === "Enter" && run()}
          />
          <button className="btn-primary" onClick={run} disabled={running}>
            {running ? <span className="spinner-sm" /> : <BarChart3 className="w-4 h-4" />}
            {running ? "Analyzing…" : "Analyze"}
          </button>
        </div>
      </div>

      {error && (
        <div className="error-banner">
          <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-400" />
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      {/* SHAP explanation */}
      <Accordion title="SHAP Feature Importance" icon={Brain} defaultOpen>
        <div className="flex items-center justify-between mb-5">
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {isLive
              ? <span>Live SHAP (TreeExplainer) for <span style={{ color: "var(--text-primary)" }} className="font-mono">{ticker}</span> · {timeframe}</span>
              : result
                ? <span className="text-amber-400">No SHAP values returned for this timeframe.</span>
                : "Enter a ticker above and click Analyze to see live SHAP feature importance."}
          </p>
          <div className="flex gap-1">
            {["1h", "4h", "24h"].map(tf => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 text-xs font-mono rounded-lg transition-all ${
                  timeframe === tf
                    ? "bg-blue-600/25 text-blue-300 border border-blue-500/30"
                    : "hover:text-gray-300"
                }`}
                style={timeframe !== tf ? { color: "var(--text-muted)" } : {}}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-6 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-3 rounded-full" style={{ background: "linear-gradient(90deg, #34d399, #059669)" }} />
            <span className="text-xs text-gray-400">Bullish driver</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-3 rounded-full" style={{ background: "linear-gradient(90deg, #dc2626, #f87171)" }} />
            <span className="text-xs text-gray-400">Bearish driver</span>
          </div>
        </div>

        <div className="space-y-0.5">
          {shap.length > 0 ? (
            shap.map((s, i) => (
              <ShapBar key={i} feature={s.feature} value={s.value} max={maxShap} />
            ))
          ) : (
            <p className="text-xs text-gray-500 py-4 text-center">
              No significant SHAP contributions for this timeframe — model is near-neutral.
            </p>
          )}
        </div>
      </Accordion>

      {/* Granger causality timeline */}
      <Accordion title="Granger Causality Timeline" icon={Link2} defaultOpen>
        <p className="text-sm text-gray-400 mb-4">
          Events that Granger-caused price movements, ordered by signal strength. Lag = hours between post and price reaction.
        </p>
        <CausalityTimeline result={result} />
      </Accordion>

      {/* Causality stats */}
      {result?.causality && (
        <Accordion title="Causality Statistics" icon={Zap}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: "Causality Score", value: `${(result.causality.causality_score * 100).toFixed(1)}%` },
              { label: "Best Lag",        value: `${result.causality.lag_hours}h` },
              { label: "P-Value",         value: result.causality.p_value?.toFixed(4) },
              { label: "Direction",       value: result.causality.causal_direction },
              { label: "Method",          value: result.causality.method || "N/A" },
              { label: "Significant",     value: result.causality.significant ? "Yes ✓" : "No" },
            ].map(s => (
              <div key={s.label} className="stat-tile">
                <p className="stat-label">{s.label}</p>
                <p className="stat-value text-base">{s.value}</p>
              </div>
            ))}
          </div>
        </Accordion>
      )}

      {/* Model internals */}
      <Accordion title="Model & Pipeline Details" icon={Brain}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <p className="label mb-3">Prediction Model</p>
            <div className="space-y-2">
              {[
                ["Model Used",        result?.model_used || "XGBoost (18-feature)"],
                ["Feature Vector",    "18 dimensions"],
                ["Timeframes",        "1h · 4h · 24h"],
                ["Confidence Index",  result?.confidence_fusion_index?.score != null ? `${result.confidence_fusion_index.score.toFixed(1)} / 100` : "—"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between items-center py-1.5 border-b border-white/5">
                  <span className="text-xs text-gray-400">{k}</span>
                  <span className="text-xs font-mono text-white">{v}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="label mb-3">NLP Pipeline</p>
            <div className="space-y-2">
              {[
                ["Sentiment Model",   "FinBERT → VADER+Lexicon"],
                ["Financial Terms",   "60+ bullish/bearish"],
                ["Bot Detection",     "Volume spike · timing analysis"],
                ["Entity Extraction", "NER · sector mapping"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between items-center py-1.5 border-b border-white/5">
                  <span className="text-xs text-gray-400">{k}</span>
                  <span className="text-xs font-mono text-white">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Accordion>
    </div>
  );
}
