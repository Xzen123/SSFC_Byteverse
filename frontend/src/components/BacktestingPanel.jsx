import React from "react";
import { History, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Card, CardHeader, CardBody } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { EmptyState } from "./ui/StatusState";

function formatImpact(val) {
  if (val === undefined || val === null) return "—";
  if (typeof val === "number") {
    return `${val >= 0 ? "+" : ""}${val.toFixed(1)}%`;
  }
  return String(val);
}

const OUTCOME_TONE = {
  BULLISH: { tone: "positive", icon: TrendingUp },
  BEARISH: { tone: "negative", icon: TrendingDown },
  STABLE: { tone: "warning", icon: Minus },
};

export default function BacktestingPanel({ matches }) {
  if (!matches || matches.length === 0) {
    return <EmptyState icon={History} title="No historical setup matches found" />;
  }

  return (
    <Card>
      <CardHeader
        title="Historical Setup Matches"
        subtitle={`${matches.length} comparable window${matches.length !== 1 ? "s" : ""}`}
        icon={History}
      />

      <CardBody className="space-y-3">
        {matches.map((match, idx) => {
          const impactStr = formatImpact(match.price_impact_24h);
          const meta = OUTCOME_TONE[match.outcome] || OUTCOME_TONE.STABLE;
          const Icon = meta.icon;

          return (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-neutral-950 border border-neutral-800"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-neutral-100">
                    {match.setup ?? "Historical setup"}
                  </span>
                  <Badge tone="accent" className="font-mono">
                    {((match.similarity ?? 0) * 100).toFixed(0)}% match
                  </Badge>
                </div>
                <p className="text-xs font-mono text-neutral-400">
                  {match.date ?? "—"}
                  {match.realized_vol !== undefined ? ` · Vol ${match.realized_vol.toFixed(1)}%` : ""}
                </p>
              </div>

              <div className="flex items-center gap-4">
                <Badge tone={meta.tone}>
                  <Icon className="w-3 h-3" aria-hidden="true" />
                  {match.outcome ?? "STABLE"}
                </Badge>
                <span
                  className={`text-sm font-mono font-semibold ${
                    impactStr.startsWith("+")
                      ? "text-emerald-400"
                      : impactStr.startsWith("-")
                      ? "text-red-400"
                      : "text-neutral-300"
                  }`}
                >
                  {impactStr}
                </span>
              </div>
            </div>
          );
        })}
      </CardBody>
    </Card>
  );
}
