import React from "react";
import { TrendingUp, TrendingDown, Minus, Clock, Zap } from "lucide-react";

const TIMEFRAMES = [
  { key: "1h", label: "1 Hour", icon: Clock, delay: "0ms" },
  { key: "4h", label: "4 Hours", icon: Clock, delay: "80ms" },
  { key: "24h", label: "24 Hours", icon: Clock, delay: "160ms" },
];

const DIRECTION_CONFIG = {
  UP: {
    icon: TrendingUp,
    label: "BULLISH",
    textClass: "text-emerald-400",
    bgClass: "bg-emerald-400/10",
    borderClass: "border-emerald-400/25",
    fillClass: "bg-emerald-400",
    glowStyle: { boxShadow: "0 0 30px rgba(16,185,129,0.12)" },
  },
  DOWN: {
    icon: TrendingDown,
    label: "BEARISH",
    textClass: "text-red-400",
    bgClass: "bg-red-400/10",
    borderClass: "border-red-400/25",
    fillClass: "bg-red-400",
    glowStyle: { boxShadow: "0 0 30px rgba(239,68,68,0.12)" },
  },
  STABLE: {
    icon: Minus,
    label: "SIDEWAYS",
    textClass: "text-amber-400",
    bgClass: "bg-amber-400/10",
    borderClass: "border-amber-400/25",
    fillClass: "bg-amber-400",
    glowStyle: { boxShadow: "0 0 30px rgba(245,158,11,0.12)" },
  },
};

function PredictionCard({ timeframe, data, delay }) {
  if (!data) return null;

  const { direction, confidence, score } = data;
  const cfg = DIRECTION_CONFIG[direction] || DIRECTION_CONFIG.STABLE;
  const Icon = cfg.icon;

  return (
    <div
      className={`glass-card p-6 border ${cfg.borderClass} hover:scale-[1.02] transition-all duration-300 animate-float-up`}
      style={{ animationDelay: delay, ...cfg.glowStyle }}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 text-gray-400 text-xs font-medium uppercase tracking-wider">
          <Clock className="w-3.5 h-3.5" />
          {timeframe.label}
        </div>
        <div className={`${cfg.bgClass} ${cfg.textClass} text-xs font-bold px-2.5 py-1 rounded-lg border ${cfg.borderClass}`}>
          {timeframe.key}
        </div>
      </div>

      {/* Direction */}
      <div className="flex items-center gap-3 mb-5">
        <div className={`w-12 h-12 rounded-2xl ${cfg.bgClass} flex items-center justify-center border ${cfg.borderClass}`}>
          <Icon className={`w-6 h-6 ${cfg.textClass}`} />
        </div>
        <div>
          <div className={`text-2xl font-black ${cfg.textClass}`}>{direction}</div>
          <div className="text-xs text-gray-500">{cfg.label} signal</div>
        </div>
      </div>

      {/* Confidence Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-500">Confidence</span>
          <span className={`font-bold font-mono ${cfg.textClass}`}>{confidence}%</span>
        </div>
        <div className="confidence-bar">
          <div
            className={`confidence-fill ${cfg.fillClass}`}
            style={{ width: `${confidence}%`, opacity: 0.85 }}
          />
        </div>
      </div>

      {/* Signal strength */}
      <div className="mt-4 flex items-center gap-2 text-xs text-gray-500">
        <Zap className="w-3 h-3" />
        Signal strength: <span className="font-mono text-gray-400">{Math.abs(score * 100).toFixed(1)}%</span>
      </div>
    </div>
  );
}

export default function PredictionCards({ predictions = {}, ticker = "" }) {
  if (!predictions || Object.keys(predictions).length === 0) {
    return null;
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Zap className="w-4 h-4 text-primary-400" />
        <h3 className="text-sm font-semibold text-gray-300">AI Predictions — {ticker}</h3>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {TIMEFRAMES.map((tf) => (
          <PredictionCard
            key={tf.key}
            timeframe={tf}
            data={predictions[tf.key]}
            delay={tf.delay}
          />
        ))}
      </div>
    </div>
  );
}
