import React from "react";
import { Globe, Wind, ArrowUpRight, ArrowDownRight, Minus, AlertTriangle, Wifi, WifiOff } from "lucide-react";

export default function MacroRegime({ macroData }) {
  if (!macroData) return null;

  const {
    tailwind_score = 0,
    vix         = {},
    spy         = {},
    dxy         = {},
    treasuries  = {},
    risk_modifier,
    live_signals,
  } = macroData;

  const getScoreColor = (score) => {
    if (score >= 30)  return "text-emerald-400";
    if (score >= 0)   return "text-emerald-200";
    if (score >= -30) return "text-orange-400";
    return "text-red-500";
  };

  // Safely extract direction/regime label — VIX uses "regime", others use "direction"
  const getLabel = (data) => data?.direction ?? data?.regime ?? "—";

  // Whether the signal impact is positive, negative or zero
  const isPos     = (data) => (data?.impact ?? 0) > 0;
  const isNeg     = (data) => (data?.impact ?? 0) < 0;
  const isNeutral = (data) => (data?.impact ?? 0) === 0;

  const MetricCard = ({ label, data = {}, valueFormatter }) => {
    const label_  = getLabel(data);
    const pos     = isPos(data);
    const neg     = isNeg(data);
    const neutral = isNeutral(data);
    const Icon    = neutral ? Minus : pos ? ArrowUpRight : ArrowDownRight;
    const impactColor = neutral
      ? "bg-white/5 border-white/10 text-gray-400"
      : pos
      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
      : "bg-red-500/10 border-red-500/20 text-red-400";

    // Value display — handle numeric vs derived
    const displayVal = valueFormatter
      ? valueFormatter(data)
      : data?.value !== undefined
      ? String(data.value)
      : "—";

    return (
      <div className="flex flex-col bg-white/5 border border-white/5 rounded-xl p-3">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] text-gray-500 uppercase tracking-wider">{label}</span>
          {data?.source === "live" && (
            <span className="text-[8px] text-emerald-500/70 flex items-center gap-0.5">
              <Wifi className="w-2.5 h-2.5" /> live
            </span>
          )}
          {data?.source === "fallback" && (
            <span className="text-[8px] text-gray-600 flex items-center gap-0.5">
              <WifiOff className="w-2.5 h-2.5" /> est.
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
           <span className="text-sm font-mono font-bold text-white">{displayVal}</span>
           <span className={`text-[10px] px-1.5 py-[2px] rounded font-bold border flex items-center gap-0.5 ${impactColor}`}>
              <Icon className="w-2.5 h-2.5" />
              {label_}
           </span>
        </div>
        {data?.change_pct !== undefined && (
          <span className={`text-[9px] mt-0.5 ${data.change_pct >= 0 ? "text-emerald-400/60" : "text-red-400/60"}`}>
            {data.change_pct >= 0 ? "+" : ""}{data.change_pct}% today
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="glass-card p-5">
      <div className="flex items-center gap-2 mb-4">
        <Globe className="w-4 h-4 text-purple-400" />
        <h3 className="text-sm font-semibold text-white">Macro Regime Overlay</h3>

        {live_signals !== undefined && (
          <span className={`ml-2 text-[9px] px-1.5 py-0.5 rounded font-mono ${
            live_signals >= 3
              ? "text-emerald-400 bg-emerald-500/10"
              : "text-amber-400 bg-amber-500/10"
          }`}>
            {live_signals}/4 live
          </span>
        )}

        {risk_modifier === "HIGH_MACRO_RISK" && (
           <span className="ml-auto text-[9px] px-2 flex items-center gap-1 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 font-mono animate-pulse">
              <AlertTriangle className="w-3 h-3"/> HEADWIND
           </span>
        )}
      </div>

      <div className="flex flex-col items-center mb-6">
        <Wind className={`w-8 h-8 mb-2 ${getScoreColor(tailwind_score)}`} />
        <span className={`text-2xl font-black font-mono tracking-tight ${getScoreColor(tailwind_score)}`}>
           {tailwind_score > 0 ? "+" : ""}{tailwind_score}
        </span>
        <span className="text-[10px] text-gray-500 uppercase tracking-widest mt-1">Overall Tailwind Score</span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
         {/* VIX — value is volatility %, regime not direction */}
         <MetricCard
           label="VIX / Vol"
           data={vix}
           valueFormatter={(d) => d?.value !== undefined ? `${d.value}%` : "—"}
         />
         {/* SPY — value is price, change_pct is today's move */}
         <MetricCard
           label="SPY Momentum"
           data={spy}
           valueFormatter={(d) => d?.value !== undefined ? `$${d.value.toLocaleString()}` : "—"}
         />
         {/* DXY — value is dollar index */}
         <MetricCard
           label="DXY Trend"
           data={dxy}
           valueFormatter={(d) => d?.value !== undefined ? d.value.toFixed(2) : "—"}
         />
         {/* 10Y Treasury — value is yield % */}
         <MetricCard
           label="10Y Treasury"
           data={treasuries}
           valueFormatter={(d) => d?.value !== undefined ? `${d.value}%` : "—"}
         />
      </div>
    </div>
  );
}
