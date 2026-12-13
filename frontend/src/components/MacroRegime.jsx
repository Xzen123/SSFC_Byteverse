import React from "react";
import { Globe, ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
import { Card, CardHeader, CardBody } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { EmptyState } from "./ui/StatusState";

function MetricCard({ label, data = {}, valueFormatter }) {
  const labelText = data?.direction ?? data?.regime ?? "—";
  const impact = data?.impact ?? 0;
  const Icon = impact === 0 ? Minus : impact > 0 ? ArrowUpRight : ArrowDownRight;
  const tone = impact === 0 ? "neutral" : impact > 0 ? "positive" : "negative";
  const displayVal = valueFormatter
    ? valueFormatter(data)
    : data?.value !== undefined
    ? String(data.value)
    : "—";

  return (
    <div className="p-3.5 rounded-lg bg-neutral-950 border border-neutral-800 space-y-1.5">
      <div className="flex items-center justify-between text-xs text-neutral-400">
        <span>{label}</span>
        {data?.source && <span className="font-mono text-neutral-500">{data.source}</span>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-mono font-semibold text-neutral-100">{displayVal}</span>
        <Badge tone={tone}>
          <Icon className="w-3 h-3" aria-hidden="true" />
          {labelText}
        </Badge>
      </div>
      {data?.change_pct !== undefined && (
        <p className={`text-xs font-mono ${data.change_pct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
          {data.change_pct >= 0 ? "+" : ""}
          {data.change_pct}% today
        </p>
      )}
    </div>
  );
}

export default function MacroRegime({ macroData }) {
  if (!macroData) return <EmptyState icon={Globe} title="Macro overlay unavailable" />;

  const {
    tailwind_score = 0,
    vix = {},
    spy = {},
    dxy = {},
    treasuries = {},
    risk_modifier,
    live_signals,
  } = macroData;

  const scoreColor =
    tailwind_score >= 20
      ? "text-emerald-400"
      : tailwind_score >= -20
      ? "text-amber-400"
      : "text-red-400";

  return (
    <Card>
      <CardHeader
        title="Macro Regime Overlay"
        subtitle={live_signals !== undefined ? `${live_signals}/4 live macro signals` : undefined}
        icon={Globe}
        action={
          risk_modifier === "HIGH_MACRO_RISK" ? <Badge tone="negative">Headwind</Badge> : null
        }
      />
      <CardBody className="space-y-5">
        <div className="flex items-baseline justify-between p-4 rounded-lg bg-neutral-950 border border-neutral-800">
          <span className="text-xs text-neutral-400">Overall Tailwind Score</span>
          <span className={`text-2xl font-bold font-mono ${scoreColor}`}>
            {tailwind_score > 0 ? "+" : ""}
            {tailwind_score}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <MetricCard
            label="VIX Volatility"
            data={vix}
            valueFormatter={(d) => (d?.value !== undefined ? `${d.value}%` : "—")}
          />
          <MetricCard
            label="SPY Momentum"
            data={spy}
            valueFormatter={(d) => (d?.value !== undefined ? `$${d.value.toLocaleString()}` : "—")}
          />
          <MetricCard
            label="DXY Trend"
            data={dxy}
            valueFormatter={(d) => (d?.value !== undefined ? Number(d.value).toFixed(2) : "—")}
          />
          <MetricCard
            label="10Y Treasury"
            data={treasuries}
            valueFormatter={(d) => (d?.value !== undefined ? `${d.value}%` : "—")}
          />
        </div>
      </CardBody>
    </Card>
  );
}
