import React, { useEffect, useRef, useState } from "react";
import { Gauge, ShieldAlert, Info, TrendingUp, Users, Zap, Radio, BarChart2, MessageSquare, CheckCircle2, XCircle } from "lucide-react";

/* ── Gauge Arc (SVG-based, no canvas flicker) ─────────────────────────────── */
function GaugeArc({ score }) {
  const size   = 180;
  const cx     = size / 2;
  const cy     = size * 0.62;
  const r      = size * 0.38;
  const stroke = size * 0.065;
  const start  = Math.PI;       // 180°
  const total  = Math.PI;       // sweeps 180°

  // Score → end angle
  const fillEnd = start + (Math.min(score, 100) / 100) * total;

  // Color zones background arc segments
  const zones = [
    { start: 0,    end: 0.35, color: "rgba(239,68,68,0.25)" },
    { start: 0.35, end: 0.50, color: "rgba(249,115,22,0.25)" },
    { start: 0.50, end: 0.65, color: "rgba(234,179,8,0.25)" },
    { start: 0.65, end: 0.80, color: "rgba(132,204,22,0.25)" },
    { start: 0.80, end: 1.00, color: "rgba(34,197,94,0.25)" },
  ];

  function arc(s, e) {
    const as = start + s * total;
    const ae = start + e * total;
    return `M ${cx + r * Math.cos(as)} ${cy + r * Math.sin(as)} A ${r} ${r} 0 ${(e - s) > 0.5 ? 1 : 0} 1 ${cx + r * Math.cos(ae)} ${cy + r * Math.sin(ae)}`;
  }

  const fillColor =
    score >= 80 ? "#22c55e" :
    score >= 65 ? "#84cc16" :
    score >= 50 ? "#eab308" :
    score >= 35 ? "#f97316" : "#ef4444";

  // Needle tip
  const needleAngle = start + (Math.min(score, 100) / 100) * total;
  const nx = cx + (r - stroke * 0.5) * Math.cos(needleAngle);
  const ny = cy + (r - stroke * 0.5) * Math.sin(needleAngle);

  // Tick marks at 0, 25, 50, 75, 100
  const ticks = [0, 25, 50, 75, 100];

  return (
    <svg width={size} height={size * 0.72} viewBox={`0 0 ${size} ${size * 0.72}`}>
      {/* Zone background arcs */}
      {zones.map((z, i) => (
        <path key={i} d={arc(z.start, z.end)}
          fill="none" stroke={z.color}
          strokeWidth={stroke} strokeLinecap="butt" />
      ))}

      {/* Track */}
      <path d={arc(0, 1)} fill="none"
        stroke="rgba(255,255,255,0.05)"
        strokeWidth={stroke + 2} strokeLinecap="round" />

      {/* Fill */}
      <path d={arc(0, Math.min(score, 100) / 100)} fill="none"
        stroke={fillColor} strokeWidth={stroke}
        strokeLinecap="round"
        style={{ filter: `drop-shadow(0 0 6px ${fillColor}80)` }}
      />

      {/* Tick marks */}
      {ticks.map(t => {
        const a = start + (t / 100) * total;
        const inner = r - stroke * 1.1;
        const outer = r - stroke * 0.0;
        return (
          <line key={t}
            x1={cx + inner * Math.cos(a)} y1={cy + inner * Math.sin(a)}
            x2={cx + outer * Math.cos(a)} y2={cy + outer * Math.sin(a)}
            stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
        );
      })}

      {/* Tick labels */}
      {ticks.map(t => {
        const a = start + (t / 100) * total;
        const lr = r - stroke * 2.2;
        return (
          <text key={`l${t}`}
            x={cx + lr * Math.cos(a)} y={cy + lr * Math.sin(a)}
            textAnchor="middle" dominantBaseline="middle"
            fontSize="8" fill="rgba(107,114,128,0.8)"
            fontFamily="monospace">
            {t}
          </text>
        );
      })}

      {/* Needle */}
      <line x1={cx} y1={cy} x2={nx} y2={ny}
        stroke="white" strokeWidth="1.8" strokeLinecap="round"
        style={{ filter: "drop-shadow(0 0 3px rgba(255,255,255,0.6))" }} />
      <circle cx={cx} cy={cy} r={stroke * 0.35} fill="white"
        style={{ filter: "drop-shadow(0 0 4px rgba(255,255,255,0.8))" }} />

      {/* Score text */}
      <text x={cx} y={cy - stroke * 1.4}
        textAnchor="middle" dominantBaseline="middle"
        fontSize={size * 0.17} fontWeight="900"
        fill={fillColor} fontFamily="'JetBrains Mono', monospace">
        {Math.round(score)}
      </text>
      <text x={cx} y={cy + stroke * 0.8}
        textAnchor="middle" dominantBaseline="middle"
        fontSize={size * 0.065} fill="rgba(156,163,175,0.7)"
        fontFamily="Inter, sans-serif">
        CFI SCORE
      </text>
    </svg>
  );
}

/* ── Signal bar row ─────────────────────────────────────────────────────────── */
function SignalBar({ label, value, color, icon: Icon, tooltip }) {
  return (
    <div className="flex items-center gap-2 group relative">
      <Icon className="w-3 h-3 flex-shrink-0" style={{ color }} />
      <span className="text-[10px] text-gray-500 w-28 flex-shrink-0 truncate">{label}</span>
      <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-700"
          style={{ width: `${Math.min(value, 100)}%`, background: color,
                   boxShadow: `0 0 6px ${color}60` }} />
      </div>
      <span className="text-[10px] font-mono w-8 text-right flex-shrink-0"
        style={{ color }}>
        {value.toFixed(0)}
      </span>
    </div>
  );
}

/* ── Penalty row ────────────────────────────────────────────────────────────── */
function PenaltyRow({ label, value }) {
  if (!value || value <= 0) return null;
  return (
    <div className="flex items-center gap-2">
      <XCircle className="w-3 h-3 text-red-500 flex-shrink-0" />
      <span className="text-[10px] text-gray-500 flex-1">{label}</span>
      <span className="text-[10px] font-mono text-red-400">−{value.toFixed(0)}%</span>
    </div>
  );
}

/* ── Main Component ─────────────────────────────────────────────────────────── */
export default function ConfidenceFusionIndex({ cfi = null }) {
  const [tab, setTab] = useState("signals");

  if (!cfi) {
    return (
      <div className="glass-card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Gauge className="w-4 h-4 text-blue-400" />
          <h3 className="text-sm font-semibold text-gray-300">Confidence Fusion Index</h3>
        </div>
        <p className="text-xs text-gray-600 text-center py-6">Run a prediction to compute CFI</p>
      </div>
    );
  }

  const score = cfi.score        || 0;
  const grade = cfi.grade        || "F";
  const tier  = cfi.reliability_tier || "Unknown";

  const gradeColor =
    grade === "A+" ? "#22c55e" :
    grade === "A"  ? "#4ade80" :
    grade === "B"  ? "#84cc16" :
    grade === "C"  ? "#eab308" :
    grade === "D"  ? "#f97316" : "#ef4444";

  const SIGNALS = [
    { key: "nlp_score",         label: "NLP Signal",        icon: MessageSquare, color: "#60a5fa" },
    { key: "credibility_score", label: "Source Credibility", icon: ShieldAlert,   color: "#a78bfa" },
    { key: "causality_score",   label: "Granger Causality",  icon: Zap,           color: "#34d399" },
    { key: "diversity_score",   label: "Source Diversity",   icon: Radio,         color: "#fb923c" },
    { key: "volume_score",      label: "Post Volume",        icon: BarChart2,     color: "#22d3ee" },
    { key: "noise_score",       label: "Signal Purity",      icon: TrendingUp,    color: "#4ade80" },
    { key: "agreement_score",   label: "Consensus Rate",     icon: Users,         color: "#f472b6" },
  ];

  return (
    <div className="glass-card flex flex-col" style={{ background: "rgba(6,11,30,0.6)" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-blue-400" />
          <h3 className="font-semibold text-white">Confidence Fusion Index</h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-gray-500">{tier} Reliability</span>
          <span className="text-sm font-black font-mono px-2.5 py-0.5 rounded-lg border"
            style={{ color: gradeColor, borderColor: `${gradeColor}40`, background: `${gradeColor}15` }}>
            {grade}
          </span>
        </div>
      </div>

      {/* Gauge */}
      <div className="flex justify-center pt-3 pb-1">
        <GaugeArc score={score} />
      </div>

      {/* Meta row */}
      <div className="grid grid-cols-3 divide-x divide-white/5 border-t border-b border-white/5 mb-3">
        {[
          { label: "Posts",   value: cfi.post_count    ?? "—" },
          { label: "Sources", value: cfi.source_count  ?? "—" },
          { label: "Causal",  value: cfi.causality_significant ? "✓ Proven" : "Not proven" },
        ].map(m => (
          <div key={m.label} className="flex flex-col items-center py-2 px-1">
            <p className="text-[9px] text-gray-600 uppercase tracking-wider">{m.label}</p>
            <p className="text-xs font-bold font-mono mt-0.5 text-white">{m.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-0.5 px-4 mb-3">
        {["signals", "penalties", "waterfall"].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 text-[10px] py-1.5 rounded-lg font-medium transition-all ${
              tab === t ? "bg-white/[0.07] text-white" : "text-gray-600 hover:text-gray-400"
            }`}>
            {t === "signals" ? "7 Inputs" : t === "penalties" ? "Penalties" : "Waterfall"}
          </button>
        ))}
      </div>

      {/* Signal bars */}
      {tab === "signals" && (
        <div className="px-5 pb-4 space-y-2.5">
          {SIGNALS.map(s => (
            <SignalBar key={s.key}
              label={s.label}
              value={cfi[s.key] ?? 0}
              color={s.color}
              icon={s.icon}
            />
          ))}
        </div>
      )}

      {/* Penalties */}
      {tab === "penalties" && (
        <div className="px-5 pb-4 space-y-2.5">
          <PenaltyRow label="Bot Activity Detected"   value={cfi.bot_penalty      ?? 0} />
          <PenaltyRow label="Signal Conflicts"        value={cfi.conflict_penalty ?? 0} />
          <PenaltyRow label="High-Impact Anomalies"   value={cfi.anomaly_penalty  ?? 0} />

          {(cfi.total_penalty ?? 0) === 0 && (
            <div className="flex items-center gap-2 p-3 rounded-xl"
              style={{ background: "rgba(34,197,94,0.05)", border: "1px solid rgba(34,197,94,0.18)" }}>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <p className="text-xs text-emerald-400">No penalties — clean signal</p>
            </div>
          )}

          {/* Total deduction */}
          {(cfi.total_penalty ?? 0) > 0 && (
            <div className="pt-2 border-t border-white/5 flex items-center justify-between">
              <span className="text-[10px] text-gray-500 font-semibold">Total Deduction</span>
              <span className="text-sm font-black font-mono text-red-400">
                −{(cfi.total_penalty ?? 0).toFixed(0)}%
              </span>
            </div>
          )}
        </div>
      )}

      {/* Waterfall Breakdown S8 logic */}
      {tab === "waterfall" && (
        <div className="px-5 pb-4 space-y-[2px]">
            <div className="flex justify-between items-center bg-white/5 px-2 py-1.5 rounded">
                <span className="text-xs text-gray-400">Base Raw Score</span>
                <span className="text-xs font-mono font-bold text-white">{( score + (cfi.total_penalty ?? 0) - (cfi.regime_bonus ?? 0) - (cfi.bayesian_prior ?? 0) ).toFixed(1)}</span>
            </div>
            
            {(cfi.consensus_bonus ?? 0) > 0 && (
              <div className="flex justify-between items-center px-2 py-1 border-l-2 border-purple-500 ml-1">
                  <span className="text-[10px] text-purple-400">+ Multi-TF Consensus</span>
                  <span className="text-[10px] font-mono text-purple-400">+{(cfi.consensus_bonus).toFixed(1)}</span>
              </div>
            )}

            {(cfi.regime_bonus ?? 0) > 0 && (
              <div className="flex justify-between items-center px-2 py-1 border-l-2 border-emerald-500 ml-1">
                  <span className="text-[10px] text-emerald-500">+ Regime Tailwinds</span>
                  <span className="text-[10px] font-mono text-emerald-400">+{(cfi.regime_bonus).toFixed(1)}</span>
              </div>
            )}
            
            {(cfi.bayesian_prior ?? 0) > 0 && (
              <div className="flex justify-between items-center px-2 py-1 border-l-2 border-blue-500 ml-1">
                  <span className="text-[10px] text-blue-500">+ Bayesian Prior Adjust</span>
                  <span className="text-[10px] font-mono text-blue-400">+{(cfi.bayesian_prior).toFixed(1)}</span>
              </div>
            )}
            
            {(cfi.total_penalty ?? 0) > 0 && (
              <div className="flex justify-between items-center px-2 py-1 border-l-2 border-red-500 ml-1 bg-red-500/5">
                  <span className="text-[10px] text-red-500">− System Penalties</span>
                  <span className="text-[10px] font-mono text-red-400">−{(cfi.total_penalty).toFixed(1)}</span>
              </div>
            )}
            
            {cfi.time_decay_halflife && (
              <div className="flex justify-between items-center px-2 py-1 border-l-2 border-orange-500 ml-1">
                 <span className="text-[10px] text-orange-500">− Time Decay (~{cfi.time_decay_halflife}h half-life)</span>
                 <span className="text-[10px] font-mono text-orange-400">Varies</span>
              </div>
            )}
            
            <div className="flex justify-between items-center bg-blue-500/10 px-2 py-1.5 rounded mt-3">
                <span className="text-xs text-blue-300 font-bold">Final CFI</span>
                <span className="text-xs font-mono font-bold text-blue-400">{score.toFixed(1)}</span>
            </div>
        </div>
      )}

      {/* Formula footer */}
      <div className="px-5 pb-3 border-t border-white/5 pt-2 mt-auto">
        <p className="text-[9px] text-gray-700 font-mono text-center">
          CFI = NLP×0.22 + Cred×0.18 + Causal×0.16 + Vol×0.12 + Agree×0.12 + Div×0.10 + Purity×0.10 − Penalties
        </p>
      </div>
    </div>
  );
}
