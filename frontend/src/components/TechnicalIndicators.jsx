import React from "react";
import { Activity } from "lucide-react";
import { getSymbol } from "../utils/currency";
import { Card, CardHeader, CardBody } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { EmptyState } from "./ui/StatusState";

const SIGNAL_TONE = {
  BULLISH: "positive",
  OVERSOLD: "positive",
  BEARISH: "negative",
  OVERBOUGHT: "negative",
  HIGH: "accent",
  NEUTRAL: "warning",
  LOW: "neutral",
  NORMAL: "neutral",
};

function Gauge({ value, min = 0, max = 100, label, low = 30, high = 70 }) {
  const safeVal = Number.isFinite(Number(value)) ? Number(value) : null;
  const pct =
    safeVal !== null ? Math.max(0, Math.min(100, ((safeVal - min) / (max - min)) * 100)) : 0;
  const barColor =
    safeVal === null
      ? "bg-neutral-600"
      : safeVal >= high
      ? "bg-red-500"
      : safeVal <= low
      ? "bg-emerald-500"
      : "bg-amber-500";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-neutral-400">{label}</span>
        <span className="font-mono font-semibold text-neutral-100">
          {safeVal !== null ? safeVal.toFixed(1) : "—"}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-neutral-800 overflow-hidden">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function TechnicalIndicators({ indicators, currency = "USD" }) {
  if (!indicators) {
    return <EmptyState icon={Activity} title="Technical indicators unavailable" />;
  }

  const {
    rsi,
    rsi_signal = "NEUTRAL",
    ma10,
    ma50,
    ma_signal = "NEUTRAL",
    volume_trend = "NORMAL",
    momentum_score,
    current_price,
  } = indicators;

  const sym = getSymbol(currency);
  const safeMomentum = Number.isFinite(Number(momentum_score)) ? Number(momentum_score) : 0;
  const momentumPct = Math.max(0, Math.min(100, ((safeMomentum + 1) / 2) * 100));

  const fmtPrice = (val) =>
    Number.isFinite(Number(val))
      ? `${sym}${Number(val).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : "—";

  return (
    <Card>
      <CardHeader title="Technical Indicators" icon={Activity} />
      <CardBody className="space-y-5">
        <div className="space-y-2.5">
          <Gauge value={rsi} min={0} max={100} label="RSI (14)" low={30} high={70} />
          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-400">RSI Signal</span>
            <Badge tone={SIGNAL_TONE[rsi_signal] || "neutral"}>{rsi_signal}</Badge>
          </div>
        </div>

        <div className="pt-4 border-t border-neutral-800 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-neutral-400">MA 10</span>
            <span className="font-mono text-neutral-200">{fmtPrice(ma10)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-neutral-400">MA 50</span>
            <span className="font-mono text-neutral-200">{fmtPrice(ma50)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-neutral-400">Current</span>
            <span className="font-mono font-semibold text-neutral-100">{fmtPrice(current_price)}</span>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-neutral-400">MA Signal</span>
            <Badge tone={SIGNAL_TONE[ma_signal] || "neutral"}>{ma_signal}</Badge>
          </div>
        </div>

        <div className="pt-4 border-t border-neutral-800 flex items-center justify-between text-xs">
          <span className="text-neutral-400">Volume Trend</span>
          <Badge tone={SIGNAL_TONE[volume_trend] || "neutral"}>{volume_trend}</Badge>
        </div>

        <div className="pt-4 border-t border-neutral-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-400">Composite Momentum</span>
            <span
              className={`font-mono font-semibold ${
                safeMomentum > 0.1
                  ? "text-emerald-400"
                  : safeMomentum < -0.1
                  ? "text-red-400"
                  : "text-amber-400"
              }`}
            >
              {safeMomentum >= 0 ? "+" : ""}
              {(safeMomentum * 100).toFixed(1)}%
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-neutral-800 overflow-hidden">
            <div className="h-full rounded-full bg-blue-500" style={{ width: `${momentumPct}%` }} />
          </div>
        </div>
      </CardBody>
    </Card>
  );
}
