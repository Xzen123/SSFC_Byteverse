import React from "react";
import { AlertTriangle, ShieldCheck, Info } from "lucide-react";
import { Badge } from "./ui/Badge";

const RISK_CONFIG = {
  LOW: {
    label: "Low Risk",
    icon: ShieldCheck,
    tone: "positive",
    desc: "High confidence, consistent signals",
  },
  MEDIUM: {
    label: "Medium Risk",
    icon: Info,
    tone: "warning",
    desc: "Mixed signals detected",
  },
  HIGH: {
    label: "High Risk",
    icon: AlertTriangle,
    tone: "negative",
    desc: "Conflicting signals — exercise caution",
  },
};

export default function RiskIndicator({ risk = "MEDIUM" }) {
  const cfg = RISK_CONFIG[risk] || RISK_CONFIG.MEDIUM;
  const Icon = cfg.icon;

  return (
    <span title={cfg.desc}>
      <Badge tone={cfg.tone}>
        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
        {cfg.label}
      </Badge>
    </span>
  );
}
