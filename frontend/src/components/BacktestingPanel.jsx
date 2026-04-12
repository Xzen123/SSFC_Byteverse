import React from "react";
import { History, Target, CalendarDays, RefreshCw, TrendingUp, TrendingDown, Minus } from "lucide-react";

// Safely convert price_impact_24h to string regardless of backend format
function formatImpact(val) {
  if (val === undefined || val === null) return "—";
  if (typeof val === "number") {
    const sign = val >= 0 ? "+" : "";
    return `${sign}${val.toFixed(1)}%`;
  }
  return String(val);
}

function impactColor(str) {
  if (!str || str === "—") return "text-gray-400";
  if (str.startsWith("+")) return "text-emerald-400";
  if (str.startsWith("-")) return "text-red-400";
  return "text-amber-400";
}

const OUTCOME_STYLE = {
  BULLISH: { color: "text-emerald-400", icon: TrendingUp,   bg: "bg-emerald-500/10", border: "border-emerald-500/20" },
  BEARISH: { color: "text-red-400",     icon: TrendingDown, bg: "bg-red-500/10",     border: "border-red-500/20"     },
  STABLE:  { color: "text-amber-400",   icon: Minus,        bg: "bg-amber-500/10",   border: "border-amber-500/20"   },
};

export default function BacktestingPanel({ matches }) {
  if (!matches || matches.length === 0) return null;

  return (
    <div className="glass-card p-5">
      <div className="flex items-center gap-2 mb-4 border-b border-white/5 pb-3">
        <History className="w-4 h-4 text-emerald-400" />
        <h3 className="text-sm font-semibold text-white">Historical Setup Matches</h3>
        <span className="ml-auto text-[10px] text-gray-600 font-mono">{matches.length} match{matches.length !== 1 ? "es" : ""}</span>
      </div>

      <div className="space-y-3">
         {matches.map((match, idx) => {
           const impactStr = formatImpact(match.price_impact_24h);
           const style     = OUTCOME_STYLE[match.outcome] ?? OUTCOME_STYLE.STABLE;
           const Icon      = style.icon;

           return (
             <div
               key={idx}
               className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 transition-colors gap-3"
             >
               <div className="flex items-start gap-3">
                  <div className={`w-8 h-8 rounded-full ${style.bg} flex items-center justify-center flex-shrink-0 border ${style.border}`}>
                     <Target className={`w-3.5 h-3.5 ${style.color}`} />
                  </div>

                  <div>
                      <div className="flex items-center gap-2 mb-1">
                         <p className="text-xs font-semibold text-gray-300">{match.setup ?? "Unknown setup"}</p>
                         <span className="text-[9px] px-1.5 py-0.5 rounded font-mono bg-blue-500/10 text-blue-400 border border-blue-500/20">
                            {((match.similarity ?? 0) * 100).toFixed(0)}% Match
                         </span>
                      </div>

                      <div className="flex items-center gap-2 text-[10px] text-gray-500 font-mono">
                         <CalendarDays className="w-3 h-3" />
                         {match.date ?? "—"}
                         {match.realized_vol !== undefined && (
                           <span className="text-gray-600">· vol {match.realized_vol.toFixed(1)}%</span>
                         )}
                      </div>
                  </div>
               </div>

               <div className="flex items-center gap-4 bg-black/20 px-4 py-2 rounded-lg sm:w-auto w-full justify-between">
                  <div className="flex flex-col">
                     <span className="text-[9px] text-gray-500 uppercase tracking-wider mb-0.5">Outcome</span>
                     <span className={`text-xs font-bold font-mono flex items-center gap-1 ${style.color}`}>
                        <Icon className="w-3 h-3" />
                        {match.outcome ?? "STABLE"}
                     </span>
                  </div>
                  <div className="h-6 w-px bg-white/10" />
                  <div className="flex flex-col items-end">
                     <span className="text-[9px] text-gray-500 uppercase tracking-wider mb-0.5">24h Move</span>
                     <span className={`text-xs font-bold font-mono ${impactColor(impactStr)}`}>
                        {impactStr}
                     </span>
                  </div>
               </div>
             </div>
           );
         })}
      </div>

       <div className="mt-4 flex items-center justify-center gap-1.5 text-[9px] text-gray-600">
           <RefreshCw className="w-3 h-3" />
           Powered by 2-Year Historical Pattern Matching · yfinance
       </div>
    </div>
  );
}
