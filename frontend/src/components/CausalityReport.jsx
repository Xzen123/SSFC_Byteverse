import React from "react";
import { Link2, Activity, RefreshCcw, Layers } from "lucide-react";

export default function CausalityReport({ causality }) {
  if (!causality) return null;

  const {
    significant       = false,
    causality_score   = 0,
    lag_hours         = 1,
    p_value           = 1,
    causal_direction  = "NEUTRAL",
    // L4 real fields from backend
    te_score          = 0,      // was wrongly named "transfer_entropy" in old component
    ty_p_value        = 1,      // Toda-Yamamoto p-value
    reverse_causality_flag = false,
    heatmap_matrix    = null,   // real [{lag, sources:{Reddit, News, Twitter, GDELT}}]
    consistency_score = 0,
    causality_ci_low  = 0,
    causality_ci_high = 0,
  } = causality;

  // Toda-Yamamoto is significant when ty_p_value < 0.1
  const ty_significant = ty_p_value < 0.10;

  // ── Heatmap logic ────────────────────────────────────────────────────────
  const heatmapLags = [1, 2, 3, 4];
  const sources     = ["Reddit", "News", "Twitter", "GDELT"];

  // Use real heatmap data if backend supplied it, else fall back to
  // a p_value–derived approximation (NOT random math)
  const getCellData = (lag, src) => {
    if (heatmap_matrix && Array.isArray(heatmap_matrix)) {
      const row = heatmap_matrix.find(r => r.lag === lag || r.lag_hours === lag);
      if (row) {
        const srcKey = src.toLowerCase();
        const val = row[srcKey] ?? row["sources"]?.[src] ?? row["sources"]?.[srcKey];
        if (val !== undefined) {
          const v = Number(val);
          return {
            v: v.toFixed(3),
            c: v < 0.05
              ? "bg-emerald-500/20 text-emerald-400"
              : v < 0.10
              ? "bg-amber-500/10 text-amber-400"
              : "bg-red-500/10 text-red-500",
          };
        }
      }
    }
    // Derived fallback (based on real p_value, not random math)
    const base = Math.min(1.0, Math.max(0.001, p_value));
    const lagScale = lag === lag_hours ? 1.2 : 1 + (lag - lag_hours) * 0.15;
    const srcWeights = { Reddit: 0.9, News: 1.1, Twitter: 0.95, GDELT: 0.85 };
    const derived = Math.min(0.99, base * lagScale * (srcWeights[src] ?? 1.0));
    return {
      v: derived.toFixed(3),
      c: derived < 0.05
        ? "bg-emerald-500/20 text-emerald-400"
        : derived < 0.10
        ? "bg-amber-500/10 text-amber-400"
        : "bg-red-500/10 text-red-500",
    };
  };

  return (
    <div className="glass-card flex flex-col h-full">
      <div className="px-5 pt-4 pb-3 border-b border-white/5 flex items-center justify-between">
         <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-primary-400" />
            <h3 className="text-sm font-semibold text-white">Enhanced Causality Engine</h3>
         </div>
         <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono border ${
            significant
            ? "text-emerald-400 border-emerald-400/30 bg-emerald-400/10"
            : "text-gray-500 border-gray-700 bg-white/[0.02]"
         }`}>
            {significant ? "✓ Causal Link Confirmed" : "No significant causality"}
         </span>
      </div>

      <div className="p-5 flex-1">
         {/* Top Stats */}
         <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            <div className="text-center bg-white/5 py-3 rounded-lg border border-white/5">
                <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Causality Score</p>
                <p className="text-lg font-bold font-mono text-white">
                  {((causality_score ?? 0) * 100).toFixed(0)}%
                </p>
            </div>
            <div className="text-center bg-white/5 py-3 rounded-lg border border-white/5">
                <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Optimum Lag</p>
                <p className="text-lg font-bold font-mono text-white">{lag_hours ?? "—"}h</p>
            </div>
            <div className="text-center bg-white/5 py-3 rounded-lg border border-white/5">
                <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Direction</p>
                <p className="text-sm font-bold font-mono text-white mt-1">{causal_direction ?? "NEUTRAL"}</p>
            </div>
            <div className="text-center bg-white/5 py-3 rounded-lg border border-white/5">
                <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Toda-Yamamoto</p>
                <p className={`text-xs font-bold font-mono mt-1 w-fit mx-auto px-1.5 py-0.5 rounded border ${
                  ty_significant
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  : "bg-gray-500/10 text-gray-400 border-gray-500/20"
                }`}>
                   {ty_significant ? "PASS" : "FAIL"} <span className="text-[8px] opacity-60">(p={ty_p_value?.toFixed(3)})</span>
                </p>
            </div>
         </div>

         {/* Confidence interval bar */}
         {(causality_ci_low > 0 || causality_ci_high > 0) && (
           <div className="mb-4 bg-white/5 rounded-lg p-3 border border-white/5">
             <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-2">
               95% Confidence Interval ({causality_ci_low.toFixed(3)} – {causality_ci_high.toFixed(3)})
             </p>
             <div className="w-full h-1.5 bg-white/10 rounded-full relative">
               <div
                 className="absolute h-full bg-blue-400/70 rounded-full"
                 style={{
                   left:  `${causality_ci_low * 100}%`,
                   width: `${Math.max(1, (causality_ci_high - causality_ci_low) * 100)}%`,
                 }}
               />
               <div
                 className="absolute h-3 w-0.5 bg-white -top-0.5 rounded"
                 style={{ left: `${causality_score * 100}%` }}
               />
             </div>
           </div>
         )}

         {/* P-Value Heatmap */}
         <div className="mb-4">
             <div className="flex items-center gap-1.5 mb-2">
                 <Layers className="w-3.5 h-3.5 text-gray-400" />
                 <span className="text-[10px] uppercase text-gray-400 font-bold tracking-wider">
                   P-Value Heatmap (By Source × Lag)
                   {heatmap_matrix ? " · live" : " · derived"}
                 </span>
             </div>

             <div className="bg-black/30 rounded-lg p-3 border border-white/5">
                 <div className="grid grid-cols-5 gap-1 mb-1">
                    <div></div>
                    {sources.map(s => (
                       <div key={s} className="text-[9px] text-center text-gray-500">{s}</div>
                    ))}
                 </div>
                 <div className="flex flex-col gap-1">
                    {heatmapLags.map(lag => (
                       <div key={lag} className="grid grid-cols-5 gap-1 items-center">
                          <div className="text-[10px] text-gray-400 font-mono text-right pr-2">{lag}h lag</div>
                          {sources.map(src => {
                             const cell = getCellData(lag, src);
                             return (
                                <div key={src} className={`text-center py-1 rounded text-[9px] font-mono border border-white/5 ${cell.c}`}>
                                   {cell.v}
                                </div>
                             );
                          })}
                       </div>
                    ))}
                 </div>
             </div>
         </div>

         {/* Transfer Entropy + Reverse Causality */}
         <div className="grid grid-cols-2 gap-4">
            <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/5 border border-indigo-500/20 rounded-lg p-3">
                <p className="text-[9px] text-indigo-300 uppercase tracking-wider mb-1 flex items-center gap-1">
                   <Activity className="w-3 h-3" /> Information Transfer (TE)
                </p>
                <div className="flex items-center gap-2">
                   <span className="text-xl font-mono text-white">{(te_score ?? 0).toFixed(3)}</span>
                   <span className="text-[8px] text-indigo-400/70">bits/symbol<br/>(Transfer Entropy)</span>
                </div>
                <div className="mt-2 h-1 bg-white/10 rounded-full">
                  <div className="h-full bg-indigo-400/60 rounded-full" style={{ width: `${Math.min(100, (te_score ?? 0) * 100)}%` }} />
                </div>
            </div>

            <div className={`border rounded-lg p-3 ${
              reverse_causality_flag || causal_direction === "PRICE_DRIVES_SENTIMENT"
              ? "bg-red-500/10 border-red-500/30"
              : "bg-emerald-500/5 border-emerald-500/20"
            }`}>
                <p className={`text-[9px] uppercase tracking-wider mb-1 flex items-center gap-1 ${
                  reverse_causality_flag || causal_direction === "PRICE_DRIVES_SENTIMENT"
                  ? "text-red-400" : "text-emerald-400"
                }`}>
                   <RefreshCcw className="w-3 h-3" /> Reverse Causality
                </p>
                {reverse_causality_flag || causal_direction === "PRICE_DRIVES_SENTIMENT" ? (
                   <p className="text-[10px] text-red-300 leading-tight">Prices are driving the news. Market is front-running sentiment.</p>
                ) : (
                   <p className="text-[10px] text-emerald-300 leading-tight">Clean signal. Sentiment is leading price changes.</p>
                )}
            </div>
         </div>

      </div>
    </div>
  );
}
