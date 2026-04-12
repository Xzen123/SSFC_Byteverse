import React from "react";
import { TrendingUp, TrendingDown, Minus, Clock, Zap, Info } from "lucide-react";
import { getSymbol } from "../utils/currency";


const TIMEFRAMES = [
  { key: "1h",  label: "1 Hour",  delay: "0ms" },
  { key: "4h",  label: "4 Hours", delay: "80ms" },
  { key: "24h", label: "24 Hours",delay: "160ms" },
];

const DIR = {
  UP: {
    icon: TrendingUp,
    label: "BULLISH",
    word: "Rise",
    text:   "#34d399",
    bg:     "rgba(52,211,153,0.08)",
    border: "rgba(52,211,153,0.25)",
    fill:   "#34d399",
    glow:   "rgba(52,211,153,0.15)",
    tag:    { bg: "rgba(52,211,153,0.12)", border: "rgba(52,211,153,0.30)" },
  },
  DOWN: {
    icon: TrendingDown,
    label: "BEARISH",
    word: "Drop",
    text:   "#f87171",
    bg:     "rgba(248,113,113,0.08)",
    border: "rgba(248,113,113,0.25)",
    fill:   "#f87171",
    glow:   "rgba(248,113,113,0.15)",
    tag:    { bg: "rgba(248,113,113,0.12)", border: "rgba(248,113,113,0.30)" },
  },
  STABLE: {
    icon: Minus,
    label: "SIDEWAYS",
    word: "Flat",
    text:   "#f59e0b",
    bg:     "rgba(245,158,11,0.08)",
    border: "rgba(245,158,11,0.20)",
    fill:   "#f59e0b",
    glow:   "rgba(245,158,11,0.12)",
    tag:    { bg: "rgba(245,158,11,0.12)", border: "rgba(245,158,11,0.25)" },
  },
};

/* Contribution bar rows */
function ContribRow({ label, value, max = 0.15 }) {
  if (value === undefined || value === null) return null;
  const pct = Math.min(Math.abs(value) / max * 100, 100);
  const pos = value >= 0;
  return (
    <div className="flex items-center gap-2">
      <span className="text-[9px] text-gray-600 w-20 flex-shrink-0 truncate">{label}</span>
      <div className="flex-1 flex items-center gap-0.5">
        <div className="w-1/2 flex justify-end">
          {!pos && (
            <div className="h-1 rounded-l-full"
              style={{ width: `${pct}%`, background: "#f87171" }} />
          )}
        </div>
        <div className="w-px h-2.5 bg-white/10" />
        <div className="w-1/2">
          {pos && (
            <div className="h-1 rounded-r-full"
              style={{ width: `${pct}%`, background: "#34d399" }} />
          )}
        </div>
      </div>
      <span className="text-[9px] font-mono w-12 text-right flex-shrink-0"
        style={{ color: pos ? "#34d399" : "#f87171" }}>
        {pos ? "+" : ""}{(value * 100).toFixed(1)}%
      </span>
    </div>
  );
}

function PredictionCard({ timeframe, data, currentPrice, delay, currency = "USD" }) {
  const [showDetail, setShowDetail] = React.useState(false);
  if (!data) return null;

  const { direction = "STABLE", confidence = 0, score = 0, price_change_pct } = data;
  const cfg   = DIR[direction] || DIR.STABLE;
  const Icon  = cfg.icon;
  const sym    = getSymbol(currency);
  const pct    = price_change_pct ?? 0;
  const sign   = pct >= 0 ? "+" : "";
  const absP   = Math.abs(pct);

  /* Dollar/Rupee amount estimate */
  const dollarChange = currentPrice
    ? `${sym}${Math.abs(currentPrice * pct / 100).toFixed(currency === "INR" ? 0 : 2)}`
    : null;

  /* Probability bars */
  const probUp     = (data.prob_up     ?? 0) * 100;
  const probStable = (data.prob_stable ?? 0) * 100;
  const probDown   = (data.prob_down   ?? 0) * 100;
  const hasProbs   = probUp + probStable + probDown > 1;

  return (
    <div
      className="rounded-2xl flex flex-col overflow-hidden transition-all duration-300 hover:scale-[1.02]"
      style={{
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        boxShadow: `0 0 40px ${cfg.glow}`,
        animationDelay: delay,
      }}
    >
      {/* ── Top ribbon ── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b"
        style={{ borderColor: cfg.border }}>
        <div className="flex items-center gap-1.5 text-gray-400 text-[10px] font-medium uppercase tracking-wider">
          <Clock className="w-3 h-3" />
          {timeframe.label}
        </div>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md"
          style={{ color: cfg.text, background: cfg.tag.bg, border: `1px solid ${cfg.tag.border}` }}>
          {timeframe.key}
        </span>
      </div>

      {/* ── Body ── */}
      <div className="px-4 py-4 flex-1">

        {/* Direction + Big % */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: `${cfg.text}18`, border: `1px solid ${cfg.border}` }}>
              <Icon className="w-5 h-5" style={{ color: cfg.text }} />
            </div>
            <div>
              <div className="text-xl font-black" style={{ color: cfg.text }}>
                {direction}
              </div>
              <div className="text-[10px] text-gray-500">{cfg.label} signal</div>
            </div>
          </div>

          {/* Predicted % — headline number */}
          <div className="text-right flex-shrink-0">
            <div className="text-2xl font-black font-mono tabular-nums"
              style={{ color: cfg.text, letterSpacing: "-0.02em" }}>
              {sign}{absP.toFixed(2)}%
            </div>
            <div className="text-[9px] text-gray-600 mt-0.5">
              {dollarChange ? `≈ ${dollarChange}` : "predicted move"}
            </div>
          </div>
        </div>

        {/* Confidence bar + Agreement */}
        <div className="space-y-1 mb-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-gray-500">AI Confidence</span>
            <div className="flex items-center gap-1.5">
               {data.models_agree && (
                  <span className="text-[8px] bg-blue-500/20 text-blue-300 px-1.5 rounded-sm border border-blue-500/30">
                     LGB+XGB AGREE
                  </span>
               )}
               <span className="text-[10px] font-bold font-mono" style={{ color: cfg.text }}>
                 {confidence}%
               </span>
            </div>
          </div>
          <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-700"
              style={{ width: `${confidence}%`, background: cfg.fill, opacity: 0.8 }} />
          </div>
        </div>

        {/* Monte Carlo Simulated Range */}
        {data.monte_carlo_range && (
          <div className="mb-3 p-2 rounded-lg bg-black/20 border border-white/5">
             <div className="text-[9px] text-gray-500 mb-1 flex justify-between">
                <span>Monte Carlo 1k Range</span>
                <span>(p10 - p90)</span>
             </div>
             <div className="flex justify-between items-center text-[10px] font-mono">
                <span className="text-red-400">{data.monte_carlo_range.p10.toFixed(2)}%</span>
                <span className="text-gray-400">to</span>
                <span className="text-emerald-400">{data.monte_carlo_range.p90.toFixed(2)}%</span>
             </div>
          </div>
        )}

        {/* Signal score */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5 text-[10px] text-gray-500">
            <Zap className="w-3 h-3" />
            Signal strength
          </div>
          <span className="text-[10px] font-mono font-semibold"
            style={{ color: cfg.text }}>
            {Math.abs(score * 100).toFixed(1)}%
          </span>
        </div>

        {/* Probability bars (XGBoost only) */}
        {hasProbs && (
          <div className="mb-3">
            <div className="flex items-center gap-0.5 h-2 rounded-full overflow-hidden">
              <div className="h-full rounded-l-full" title={`Up: ${probUp.toFixed(0)}%`}
                style={{ width: `${probUp}%`, background: "#34d399" }} />
              <div className="h-full" title={`Stable: ${probStable.toFixed(0)}%`}
                style={{ width: `${probStable}%`, background: "#f59e0b" }} />
              <div className="h-full rounded-r-full" title={`Down: ${probDown.toFixed(0)}%`}
                style={{ width: `${probDown}%`, background: "#f87171" }} />
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-[8px] text-emerald-400">
                ▲ {probUp.toFixed(0)}%
              </span>
              <span className="text-[8px] text-amber-400">
                — {probStable.toFixed(0)}%
              </span>
              <span className="text-[8px] text-red-400">
                ▼ {probDown.toFixed(0)}%
              </span>
            </div>
          </div>
        )}

        {/* Detail toggle */}
        <button
          onClick={() => setShowDetail(s => !s)}
          className="flex items-center gap-1 text-[9px] text-gray-600 hover:text-gray-300 transition-colors mt-1"
        >
          <Info className="w-2.5 h-2.5" />
          {showDetail ? "Hide" : "Show"} signal breakdown
        </button>

        {/* Breakdown (collapsible) */}
        {showDetail && (
          <div className="mt-3 pt-3 space-y-1.5 border-t" style={{ borderColor: cfg.border }}>
            <p className="text-[9px] text-gray-600 uppercase tracking-wider mb-2">Signal contributions</p>
            <ContribRow label="Sentiment"    value={data.sentiment_contribution} />
            <ContribRow label="Technical"    value={data.technical_contribution} />
            <ContribRow label="Volume"       value={data.volume_contribution} />
            <ContribRow label="Fundamentals" value={data.fundamentals_contribution} />
            <ContribRow label="Causality"    value={data.causality_contribution} />
            <ContribRow label="Ultimatum"    value={data.ultimatum_contribution} />
          </div>
        )}
      </div>
    </div>
  );
}

export default function PredictionCards({ predictions = {}, ticker = "", currentPrice = null, currency = "USD" }) {
  if (!predictions || Object.keys(predictions).length === 0) return null;
  const sym = getSymbol(currency);

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Zap className="w-4 h-4 text-blue-400" />
        <h3 className="font-semibold text-white">
          AI Price Predictions — <span className="text-blue-400">{ticker}</span>
        </h3>
        {currentPrice && (
          <span className="ml-auto text-xs font-mono text-gray-500">
            Current: <span className="text-white">{sym}{currentPrice?.toLocaleString()}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {TIMEFRAMES.map(tf => (
          <PredictionCard
            key={tf.key}
            timeframe={tf}
            data={predictions[tf.key]}
            currentPrice={currentPrice}
            currency={currency}
            delay={tf.delay}
          />
        ))}
      </div>

      <p className="mt-3 text-[10px] text-gray-700 text-center">
        ⚠ Percentage estimates are volatility-weighted projections, not financial advice.
        Accuracy depends on news quality and market conditions.
      </p>
    </div>
  );
}
