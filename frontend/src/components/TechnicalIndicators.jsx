import React from "react";
import { Activity, TrendingUp, TrendingDown, Minus, BarChart2, Volume2 } from "lucide-react";

function Gauge({ value, min = 0, max = 100, label, low = 30, high = 70 }) {
  const pct = ((value - min) / (max - min)) * 100;
  const color =
    value >= high ? "#ef4444" : value <= low ? "#10b981" : "#f59e0b";

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-gray-500">{label}</span>
        <span className="font-mono font-bold" style={{ color }}>{value?.toFixed(1)}</span>
      </div>
      <div className="h-2 rounded-full bg-white/5 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}66, ${color})` }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-gray-700">
        <span>{min}</span>
        <span className="text-gray-600">Oversold ←→ Overbought</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

function SignalBadge({ signal }) {
  const config = {
    BULLISH: { label: "BULLISH", cls: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20" },
    BEARISH: { label: "BEARISH", cls: "text-red-400 bg-red-400/10 border-red-400/20" },
    NEUTRAL: { label: "NEUTRAL", cls: "text-amber-400 bg-amber-400/10 border-amber-400/20" },
    OVERBOUGHT: { label: "OVERBOUGHT", cls: "text-red-400 bg-red-400/10 border-red-400/20" },
    OVERSOLD: { label: "OVERSOLD", cls: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20" },
    HIGH: { label: "HIGH VOL", cls: "text-blue-400 bg-blue-400/10 border-blue-400/20" },
    LOW: { label: "LOW VOL", cls: "text-gray-400 bg-gray-400/10 border-gray-400/20" },
    NORMAL: { label: "NORMAL", cls: "text-gray-400 bg-gray-800 border-gray-700" },
  };
  const c = config[signal] || config.NEUTRAL;
  return (
    <span className={`text-xs font-bold px-2 py-0.5 rounded-md border ${c.cls}`}>{c.label}</span>
  );
}

export default function TechnicalIndicators({ indicators }) {
  if (!indicators) {
    return (
      <div className="glass-card p-6">
        <p className="text-sm text-gray-500">Technical indicators loading...</p>
      </div>
    );
  }

  const { rsi, rsi_signal, ma10, ma50, ma_signal, volume_trend, momentum_score, current_price } = indicators;
  const momentumPct = ((momentum_score + 1) / 2) * 100; // map -1..1 → 0..100

  return (
    <div className="glass-card p-6 space-y-5">
      <div className="flex items-center gap-2 mb-2">
        <Activity className="w-4 h-4 text-primary-400" />
        <h3 className="text-sm font-semibold text-gray-300">Technical Indicators</h3>
      </div>

      {/* RSI Gauge */}
      <Gauge value={rsi} min={0} max={100} label="RSI (14)" low={30} high={70} />
      <div className="flex items-center justify-between text-xs">
        <span className="text-gray-500">RSI Signal</span>
        <SignalBadge signal={rsi_signal} />
      </div>

      {/* Divider */}
      <div className="border-t border-white/5" />

      {/* Moving Averages */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
          <TrendingUp className="w-3.5 h-3.5" />
          Moving Averages
        </div>
        {[
          { label: "MA 10", value: ma10 },
          { label: "MA 50", value: ma50 },
          { label: "Current", value: current_price, bold: true },
        ].map(({ label, value, bold }) => (
          <div key={label} className="flex items-center justify-between text-xs">
            <span className="text-gray-500">{label}</span>
            <span className={`font-mono ${bold ? "font-bold text-white" : "text-gray-300"}`}>
              ${value?.toFixed(2)}
            </span>
          </div>
        ))}
        <div className="flex items-center justify-between text-xs mt-1">
          <span className="text-gray-500">MA Signal</span>
          <SignalBadge signal={ma_signal} />
        </div>
      </div>

      {/* Divider */}
      <div className="border-t border-white/5" />

      {/* Volume */}
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-gray-500">
          <Volume2 className="w-3.5 h-3.5" />
          Volume Trend
        </div>
        <SignalBadge signal={volume_trend} />
      </div>

      {/* Divider */}
      <div className="border-t border-white/5" />

      {/* Momentum */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-500">Composite Momentum</span>
          <span className={`font-mono font-bold ${
            momentum_score > 0.1 ? "text-emerald-400" : momentum_score < -0.1 ? "text-red-400" : "text-amber-400"
          }`}>
            {momentum_score >= 0 ? "+" : ""}{(momentum_score * 100).toFixed(1)}%
          </span>
        </div>
        <div className="h-2 rounded-full bg-white/5 relative overflow-hidden">
          {/* Center line */}
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/10" />
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              momentum_score >= 0 ? "bg-emerald-400/70 ml-[50%]" : "bg-red-400/70"
            }`}
            style={{
              width: `${Math.abs(momentumPct - 50)}%`,
              marginLeft: momentum_score >= 0 ? "50%" : `${momentumPct}%`,
            }}
          />
        </div>
        <div className="flex justify-between text-[10px] text-gray-700">
          <span>Bearish</span>
          <span>Bullish</span>
        </div>
      </div>
    </div>
  );
}
