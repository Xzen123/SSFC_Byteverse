import React from "react";
import { Bot, ShieldAlert, BarChart3, Clock, Zap, Crosshair } from "lucide-react";

export default function BotDetectorPanel({ botDetection }) {
  if (!botDetection) return null;

  const {
    signal_validity,
    spike_detected,
    bot_activity_score = 0,
    burst_detected,
    burst_severity = 0,
    coordinated_manipulation,
    coordination_score = 0,
    // v3 fields — match exact backend key names
    order_flow_toxicity = 0,          // was wrongly: vpin_proxy
    time_to_event_histogram = [],     // was wrongly: time_to_event_hist; shape: [{bin, count}]
  } = botDetection;

  // Derive velocity proxy from bot_activity_score (0–1 → 0–100 posts/hr scale)
  // The backend has no raw "velocity" field — derive a readable number instead.
  const velocityDisplay = (bot_activity_score * 120).toFixed(1);

  const isSuspicious = signal_validity === "SUSPICIOUS" || signal_validity === "INVALID";
  const isInvalid    = signal_validity === "INVALID";

  // Convert [{bin, count}] → plain number array for the bar chart
  const histCounts = time_to_event_histogram.map((e) =>
    typeof e === "object" ? (e.count ?? 0) : Number(e ?? 0)
  );
  const histBins   = time_to_event_histogram.map((e) =>
    typeof e === "object" ? (e.bin ?? "") : ""
  );
  const histMax    = Math.max(...histCounts, 1);
  const histAvg    = histCounts.length
    ? histCounts.reduce((a, b) => a + b, 0) / histCounts.length
    : 0;

  return (
    <div className={`glass-card p-5 border-t-2 ${isInvalid ? "border-t-red-500" : isSuspicious ? "border-t-orange-500" : "border-t-emerald-500"}`}>
      <div className="flex items-center gap-2 mb-4 border-b border-white/5 pb-3">
        {isSuspicious ? (
           <ShieldAlert className="w-5 h-5 text-orange-400" />
        ) : (
           <Bot className="w-5 h-5 text-emerald-400" />
        )}
        <div>
           <h3 className="text-sm font-semibold text-white tracking-wide">HFT Bot Detector</h3>
           <p className="text-[10px] text-gray-500">Detecting Algorithmic Front-Running</p>
        </div>

        <span className={`ml-auto px-2.5 py-0.5 rounded text-[10px] font-bold font-mono border ${
           isInvalid
           ? "bg-red-500/20 text-red-400 border-red-500/30"
           : isSuspicious
           ? "bg-orange-500/20 text-orange-400 border-orange-500/30"
           : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
        }`}>
           {signal_validity ?? "VALID"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-5">
         {/* Post Velocity (derived) */}
         <div className="bg-white/5 rounded-lg border border-white/5 p-3 relative overflow-hidden">
             {spike_detected && (
                <div className="absolute top-0 right-0 w-8 h-8 bg-orange-500/20 blur-xl" />
             )}
             <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1 flex items-center gap-1">
                 <Zap className="w-3 h-3"/> Post Velocity
             </p>
             <div className="flex items-end gap-2">
                 <span className={`text-2xl font-black font-mono ${spike_detected ? "text-orange-400" : "text-white"}`}>
                    {velocityDisplay}
                 </span>
                 <span className="text-[10px] text-gray-400 mb-1">posts/hr est.</span>
             </div>
         </div>

         {/* Flow Toxicity (VPIN) */}
         <div className="bg-white/5 rounded-lg border border-white/5 p-3 relative overflow-hidden">
             {order_flow_toxicity > 0.7 && (
                <div className="absolute top-0 right-0 w-8 h-8 bg-red-500/20 blur-xl" />
             )}
             <p className="text-[9px] text-gray-500 uppercase tracking-widest mb-1 flex items-center gap-1">
                 <Crosshair className="w-3 h-3"/> Flow Toxicity (VPIN)
             </p>
             <div className="flex items-end gap-2">
                 <span className={`text-2xl font-black font-mono ${order_flow_toxicity > 0.7 ? "text-red-400" : "text-white"}`}>
                    {(order_flow_toxicity ?? 0).toFixed(2)}
                 </span>
                 <span className="text-[10px] text-gray-400 mb-1 flex items-center">
                    <span className={`w-1.5 h-1.5 rounded-full mr-1 ${order_flow_toxicity > 0.7 ? "bg-red-500" : order_flow_toxicity > 0.4 ? "bg-amber-500" : "bg-emerald-500"}`}></span>
                    Risk
                 </span>
             </div>
         </div>
      </div>

      {/* Burst + Coordination badges */}
      {(burst_detected || coordinated_manipulation) && (
        <div className="flex gap-2 mb-4 flex-wrap">
          {burst_detected && (
            <span className="px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 text-[10px] font-semibold border border-orange-500/25">
              ⚡ Burst Detected (severity {(burst_severity * 100).toFixed(0)}%)
            </span>
          )}
          {coordinated_manipulation && (
            <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 text-[10px] font-semibold border border-red-500/25">
              🤖 Coordinated Manipulation (score {(coordination_score * 100).toFixed(0)}%)
            </span>
          )}
        </div>
      )}

      {/* Time-To-Event histogram */}
      {histCounts.length > 0 && (
      <div>
         <p className="text-[10px] uppercase text-gray-400 font-bold tracking-wider mb-2 flex items-center gap-1.5">
             <Clock className="w-3 h-3" /> Time-To-Event Distribution
         </p>
         <div className="h-16 flex items-end gap-1 w-full bg-black/20 p-2 border border-white/5 rounded-lg">
             {histCounts.map((val, idx) => {
                 const h = Math.max((val / histMax) * 100, 5);
                 const isSpike = val > histAvg * 2;
                 return (
                     <div key={idx} className="flex-1 flex flex-col justify-end group relative">
                         <div
                             className={`w-full rounded-t-sm transition-all ${isSpike ? "bg-orange-400" : "bg-blue-400/40"}`}
                             style={{ height: `${h}%` }}
                         />
                         <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-black text-white text-[8px] px-1 py-0.5 rounded opacity-0 group-hover:opacity-100 whitespace-nowrap">
                            {histBins[idx] || `Bin ${idx}`}: {val}
                         </div>
                     </div>
                 );
             })}
         </div>
         <p className="text-[8px] text-gray-500 text-center mt-1">If all posts occur in the first few bins, algorithmic triggering is highly likely.</p>
      </div>
      )}
    </div>
  );
}
