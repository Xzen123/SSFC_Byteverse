import React from "react";
import { AlertTriangle, ShieldCheck, Info } from "lucide-react";

const RISK_CONFIG = {
  LOW: {
    label: "LOW RISK",
    icon: ShieldCheck,
    textClass: "text-emerald-400",
    bgClass: "bg-emerald-400/10",
    borderClass: "border-emerald-400/30",
    dotClass: "bg-emerald-400",
    desc: "High confidence, consistent signals",
  },
  MEDIUM: {
    label: "MEDIUM RISK",
    icon: Info,
    textClass: "text-amber-400",
    bgClass: "bg-amber-400/10",
    borderClass: "border-amber-400/30",
    dotClass: "bg-amber-500",
    desc: "Mixed signals detected",
  },
  HIGH: {
    label: "HIGH RISK",
    icon: AlertTriangle,
    textClass: "text-red-400",
    bgClass: "bg-red-400/10",
    borderClass: "border-red-400/30",
    dotClass: "bg-red-400",
    desc: "Conflicting signals — exercise caution",
  },
};

export default function RiskIndicator({ risk = "MEDIUM" }) {
  const cfg = RISK_CONFIG[risk] || RISK_CONFIG.MEDIUM;
  const Icon = cfg.icon;

  return (
    <div
      title={cfg.desc}
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border ${cfg.bgClass} ${cfg.borderClass} cursor-help`}
    >
      <span className={`w-2 h-2 rounded-full ${cfg.dotClass} animate-pulse`} />
      <Icon className={`w-3.5 h-3.5 ${cfg.textClass}`} />
      <span className={`text-xs font-bold ${cfg.textClass}`}>{cfg.label}</span>
    </div>
  );
}
