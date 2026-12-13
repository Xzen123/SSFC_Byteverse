import React, { useState } from "react";
import { Gauge, CheckCircle2, XCircle } from "lucide-react";
import { Card, CardHeader, CardBody } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { EmptyState } from "./ui/StatusState";

function GaugeArc({ score }) {
  const size = 168;
  const cx = size / 2;
  const cy = size * 0.65;
  const r = size * 0.38;
  const stroke = 10;
  const start = Math.PI;
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));

  const arc = (frac) => {
    const end = start + frac * Math.PI;
    return `M ${cx + r * Math.cos(start)} ${cy + r * Math.sin(start)} A ${r} ${r} 0 ${
      frac > 0.5 ? 1 : 0
    } 1 ${cx + r * Math.cos(end)} ${cy + r * Math.sin(end)}`;
  };

  const fillColor =
    clamped >= 70 ? "#10b981" : clamped >= 50 ? "#f59e0b" : "#ef4444";

  return (
    <svg width={size} height={size * 0.65} viewBox={`0 0 ${size} ${size * 0.68}`} aria-label={`CFI score ${Math.round(clamped)}`}>
      <path d={arc(1)} fill="none" stroke="#27272a" strokeWidth={stroke} strokeLinecap="round" />
      <path d={arc(clamped / 100)} fill="none" stroke={fillColor} strokeWidth={stroke} strokeLinecap="round" />
      <text
        x={cx}
        y={cy - 10}
        textAnchor="middle"
        fontSize="26"
        fontWeight="700"
        fill={fillColor}
        fontFamily="JetBrains Mono, monospace"
      >
        {Math.round(clamped)}
      </text>
      <text
        x={cx}
        y={cy + 10}
        textAnchor="middle"
        fontSize="10"
        fill="#a1a1aa"
        fontFamily="Inter, sans-serif"
      >
        CFI SCORE
      </text>
    </svg>
  );
}

const SIGNALS = [
  { key: "nlp_score", label: "NLP Signal" },
  { key: "credibility_score", label: "Source Credibility" },
  { key: "causality_score", label: "Granger Causality" },
  { key: "diversity_score", label: "Source Diversity" },
  { key: "volume_score", label: "Post Volume" },
  { key: "noise_score", label: "Signal Purity" },
  { key: "agreement_score", label: "Consensus Rate" },
];

export default function ConfidenceFusionIndex({ cfi = null }) {
  const [tab, setTab] = useState("signals");

  if (!cfi) {
    return <EmptyState icon={Gauge} title="Confidence Fusion Index unavailable" />;
  }

  const score = cfi.score || 0;
  const grade = cfi.grade || "F";
  const tier = cfi.reliability_tier || "Unknown";
  const gradeTone =
    grade.startsWith("A") || grade === "B"
      ? "positive"
      : grade === "C"
      ? "warning"
      : "negative";

  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Confidence Fusion Index"
        subtitle={`${tier} reliability`}
        icon={Gauge}
        action={<Badge tone={gradeTone} className="font-mono">{grade}</Badge>}
      />

      <CardBody className="space-y-4 flex-1 flex flex-col">
        <div className="flex justify-center">
          <GaugeArc score={score} />
        </div>

        <div className="grid grid-cols-3 divide-x divide-neutral-800 border border-neutral-800 rounded-lg bg-neutral-950 text-center py-2">
          <div>
            <p className="text-xs text-neutral-400">Posts</p>
            <p className="text-sm font-mono font-semibold text-neutral-100">{cfi.post_count ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-neutral-400">Sources</p>
            <p className="text-sm font-mono font-semibold text-neutral-100">{cfi.source_count ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-neutral-400">Causal</p>
            <p className="text-sm font-mono font-semibold text-neutral-100">
              {cfi.causality_significant ? "Proven" : "Not proven"}
            </p>
          </div>
        </div>

        <div className="flex gap-1 border border-neutral-800 rounded-lg p-1 bg-neutral-950">
          {[
            { id: "signals", label: "7 Inputs" },
            { id: "penalties", label: "Penalties" },
            { id: "waterfall", label: "Breakdown" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 py-1 text-xs font-medium rounded-md transition-colors ${
                tab === t.id ? "bg-neutral-800 text-neutral-100" : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "signals" && (
          <div className="space-y-2.5">
            {SIGNALS.map((s) => {
              const val = Math.max(0, Math.min(100, Number(cfi[s.key] ?? 0)));
              return (
                <div key={s.key} className="flex items-center gap-3 text-xs">
                  <span className="text-neutral-400 w-32 flex-shrink-0 truncate">{s.label}</span>
                  <div className="flex-1 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                    <div className="h-full rounded-full bg-blue-500" style={{ width: `${val}%` }} />
                  </div>
                  <span className="font-mono text-neutral-200 w-8 text-right">{val.toFixed(0)}</span>
                </div>
              );
            })}
          </div>
        )}

        {tab === "penalties" && (
          <div className="space-y-2 text-xs">
            {[
              { label: "Bot Activity Detected", val: cfi.bot_penalty ?? 0 },
              { label: "Signal Conflicts", val: cfi.conflict_penalty ?? 0 },
              { label: "High-Impact Anomalies", val: cfi.anomaly_penalty ?? 0 },
            ]
              .filter((p) => p.val > 0)
              .map((p) => (
                <div key={p.label} className="flex items-center justify-between py-1">
                  <span className="flex items-center gap-1.5 text-neutral-300">
                    <XCircle className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
                    {p.label}
                  </span>
                  <span className="font-mono text-red-400">-{p.val.toFixed(0)}%</span>
                </div>
              ))}

            {(cfi.total_penalty ?? 0) === 0 ? (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-neutral-950 border border-neutral-800 text-emerald-400">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>No penalties applied.</span>
              </div>
            ) : (
              <div className="pt-2 border-t border-neutral-800 flex justify-between font-semibold">
                <span className="text-neutral-400">Total Deduction</span>
                <span className="font-mono text-red-400">-{(cfi.total_penalty ?? 0).toFixed(0)}%</span>
              </div>
            )}
          </div>
        )}

        {tab === "waterfall" && (
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800">
              <span className="text-neutral-400">Base Raw Score</span>
              <span className="font-mono text-neutral-100">
                {(
                  score +
                  (cfi.total_penalty ?? 0) -
                  (cfi.regime_bonus ?? 0) -
                  (cfi.bayesian_prior ?? 0)
                ).toFixed(1)}
              </span>
            </div>
            {(cfi.consensus_bonus ?? 0) > 0 && (
              <div className="flex justify-between px-3 py-1.5 text-emerald-400">
                <span>Multi-horizon consensus</span>
                <span className="font-mono">+{cfi.consensus_bonus.toFixed(1)}</span>
              </div>
            )}
            {(cfi.regime_bonus ?? 0) > 0 && (
              <div className="flex justify-between px-3 py-1.5 text-emerald-400">
                <span>Regime tailwind</span>
                <span className="font-mono">+{cfi.regime_bonus.toFixed(1)}</span>
              </div>
            )}
            {(cfi.bayesian_prior ?? 0) > 0 && (
              <div className="flex justify-between px-3 py-1.5 text-blue-400">
                <span>Bayesian prior</span>
                <span className="font-mono">+{cfi.bayesian_prior.toFixed(1)}</span>
              </div>
            )}
            {(cfi.total_penalty ?? 0) > 0 && (
              <div className="flex justify-between px-3 py-1.5 text-red-400">
                <span>System penalties</span>
                <span className="font-mono">-{cfi.total_penalty.toFixed(1)}</span>
              </div>
            )}
            <div className="flex justify-between px-3 py-2 rounded-lg bg-neutral-800 font-semibold">
              <span className="text-neutral-100">Final CFI</span>
              <span className="font-mono text-neutral-100">{score.toFixed(1)}</span>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
