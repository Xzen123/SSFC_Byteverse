import React, { useState } from "react";
import { TrendingUp, TrendingDown, Minus, ChevronDown, ChevronUp } from "lucide-react";
import { getSymbol } from "../utils/currency";
import { Card, CardBody } from "./ui/Card";
import { Badge } from "./ui/Badge";

const TIMEFRAMES = [
  { key: "1h",  label: "1 Hour" },
  { key: "4h",  label: "4 Hours" },
  { key: "24h", label: "24 Hours" },
];

const DIR_META = {
  UP:     { icon: TrendingUp,   label: "Bullish",  tone: "positive", textClass: "text-emerald-400", barClass: "bg-emerald-500" },
  DOWN:   { icon: TrendingDown, label: "Bearish",  tone: "negative", textClass: "text-red-400",     barClass: "bg-red-500" },
  STABLE: { icon: Minus,        label: "Sideways", tone: "warning",  textClass: "text-amber-400",   barClass: "bg-amber-500" },
};

function ContribRow({ label, value, max = 0.15 }) {
  if (value === undefined || value === null) return null;
  const pct = Math.min((Math.abs(value) / max) * 100, 100);
  const pos = value >= 0;

  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-neutral-400 w-24 flex-shrink-0 truncate">{label}</span>
      <div className="flex-1 flex items-center gap-1">
        <div className="w-1/2 flex justify-end">
          {!pos && <div className="h-1.5 rounded-l bg-red-500" style={{ width: `${pct}%` }} />}
        </div>
        <div className="w-px h-3 bg-neutral-700" />
        <div className="w-1/2">
          {pos && <div className="h-1.5 rounded-r bg-emerald-500" style={{ width: `${pct}%` }} />}
        </div>
      </div>
      <span className={`font-mono w-14 text-right ${pos ? "text-emerald-400" : "text-red-400"}`}>
        {pos ? "+" : ""}
        {(value * 100).toFixed(1)}%
      </span>
    </div>
  );
}

function PredictionCard({ timeframe, data, currentPrice, currency }) {
  const [showDetail, setShowDetail] = useState(false);
  if (!data) return null;

  const { direction = "STABLE", confidence = 0, score = 0, price_change_pct = 0 } = data;
  const meta = DIR_META[direction] || DIR_META.STABLE;
  const Icon = meta.icon;
  const sym = getSymbol(currency);
  const sign = price_change_pct >= 0 ? "+" : "-";
  const absP = Math.abs(price_change_pct);

  const priceDelta = currentPrice
    ? `${sym}${Math.abs((currentPrice * price_change_pct) / 100).toFixed(currency === "INR" ? 0 : 2)}`
    : null;

  const probUp = (data.prob_up ?? 0) * 100;
  const probStable = (data.prob_stable ?? 0) * 100;
  const probDown = (data.prob_down ?? 0) * 100;
  const hasProbs = probUp + probStable + probDown > 1;

  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between px-5 py-3 border-b border-neutral-800">
        <span className="text-xs font-medium text-neutral-400">{timeframe.label}</span>
        <Badge tone={meta.tone}>
          <Icon className="w-3 h-3" aria-hidden="true" />
          {direction}
        </Badge>
      </div>

      <CardBody className="p-5 space-y-4 flex-1 flex flex-col">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <p className={`text-2xl font-bold font-mono tabular-nums ${meta.textClass}`}>
              {sign}
              {absP.toFixed(2)}%
            </p>
            <p className="text-xs text-neutral-400 mt-0.5">
              {priceDelta ? `Est. move ${priceDelta}` : `${meta.label} outlook`}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm font-semibold font-mono text-neutral-100">{confidence}%</p>
            <p className="text-xs text-neutral-500">Confidence</p>
          </div>
        </div>

        <div className="h-1.5 rounded-full bg-neutral-800 overflow-hidden">
          <div className={`h-full rounded-full ${meta.barClass}`} style={{ width: `${Math.min(100, confidence)}%` }} />
        </div>

        {data.monte_carlo_range && (
          <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800">
            <span className="text-neutral-400">Range (p10–p90)</span>
            <span className="font-mono text-neutral-200">
              {data.monte_carlo_range.p10.toFixed(2)}% to {data.monte_carlo_range.p90.toFixed(2)}%
            </span>
          </div>
        )}

        <div className="flex items-center justify-between text-xs">
          <span className="text-neutral-400">Signal strength</span>
          <span className="font-mono font-medium text-neutral-200">
            {Math.abs(score * 100).toFixed(1)}%
          </span>
        </div>

        {hasProbs && (
          <div className="space-y-1.5">
            <div className="flex h-1.5 rounded-full overflow-hidden bg-neutral-800">
              <div className="bg-emerald-500" style={{ width: `${probUp}%` }} />
              <div className="bg-amber-500" style={{ width: `${probStable}%` }} />
              <div className="bg-red-500" style={{ width: `${probDown}%` }} />
            </div>
            <div className="flex justify-between text-xs font-mono text-neutral-400">
              <span>Up {probUp.toFixed(0)}%</span>
              <span>Flat {probStable.toFixed(0)}%</span>
              <span>Down {probDown.toFixed(0)}%</span>
            </div>
          </div>
        )}

        <div className="mt-auto pt-2 border-t border-neutral-800">
          <button
            type="button"
            onClick={() => setShowDetail((s) => !s)}
            aria-expanded={showDetail}
            className="flex items-center justify-between w-full text-xs text-neutral-400 hover:text-neutral-200 transition-colors"
          >
            <span>Signal breakdown</span>
            {showDetail ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showDetail && (
            <div className="mt-3 space-y-2">
              <ContribRow label="Sentiment" value={data.sentiment_contribution} />
              <ContribRow label="Technical" value={data.technical_contribution} />
              <ContribRow label="Volume" value={data.volume_contribution} />
              <ContribRow label="Fundamentals" value={data.fundamentals_contribution} />
              <ContribRow label="Causality" value={data.causality_contribution} />
              <ContribRow label="Ultimatum" value={data.ultimatum_contribution} />
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}

export default function PredictionCards({
  predictions = {},
  ticker = "",
  currentPrice = null,
  currency = "USD",
}) {
  if (!predictions || Object.keys(predictions).length === 0) return null;
  const sym = getSymbol(currency);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-neutral-100">
          Horizon Forecasts — <span className="font-mono">{ticker}</span>
        </h3>
        {currentPrice != null && (
          <span className="text-xs font-mono text-neutral-400">
            Spot: <span className="text-neutral-100">{sym}{currentPrice.toLocaleString()}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {TIMEFRAMES.map((tf) => (
          <PredictionCard
            key={tf.key}
            timeframe={tf}
            data={predictions[tf.key]}
            currentPrice={currentPrice}
            currency={currency}
          />
        ))}
      </div>

      <p className="text-xs text-neutral-500">
        Estimates are volatility-weighted projections for research purposes only, not financial advice.
      </p>
    </div>
  );
}
