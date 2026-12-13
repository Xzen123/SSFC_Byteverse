import React from "react";

const TONES = {
  neutral:  "bg-neutral-800/80 text-neutral-300 border-neutral-700",
  positive: "bg-emerald-950/60 text-emerald-300 border-emerald-800/60",
  negative: "bg-red-950/60 text-red-300 border-red-800/60",
  warning:  "bg-amber-950/60 text-amber-300 border-amber-800/60",
  accent:   "bg-blue-950/60 text-blue-300 border-blue-800/60",
};

export function Badge({ children, tone = "neutral", className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs font-medium ${TONES[tone] || TONES.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
