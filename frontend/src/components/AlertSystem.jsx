import React, { useState, useEffect, useCallback } from "react";
import { Bell, Bot, AlertOctagon, ShieldAlert, CheckCircle2, X } from "lucide-react";
import { Card, CardHeader, CardBody } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { useAuth } from "../context/AuthContext";

const SEVERITY_TONE = {
  CRITICAL: "negative",
  HIGH: "negative",
  MEDIUM: "warning",
  LOW: "accent",
};

function buildAlertsFromPrediction(prediction, ticker, prefs) {
  const alerts = [];
  const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (!prediction) return alerts;

  const bot = prediction.bot_detection || {};
  if (prefs?.hftAlerts !== false && bot.spike_detected) {
    bot.hft_alerts?.slice(0, 3).forEach((a, i) => {
      alerts.push({
        id: `bot_${i}`,
        type: "bot",
        severity: a.severity || "HIGH",
        title:
          a.type === "front-running"
            ? `HFT Front-Running Detected — ${ticker}`
            : `Volume Anomaly — ${ticker}`,
        description: a.description || `Volume spike z-score ${a.z_score} (${a.type})`,
        time: now,
      });
    });
  }

  const ult = prediction.ultimatum || {};
  if (prefs?.ultimatumAlerts !== false && ult.detected_count > 0) {
    alerts.push({
      id: "ultimatum_0",
      type: "ultimatum",
      severity: ult.top_severity || "HIGH",
      title: "Geopolitical Ultimatum Detected",
      description: `${ult.detected_count} post(s) matched ultimatum patterns`,
      time: now,
    });
  }

  prediction.conflicts?.forEach((c, i) => {
    alerts.push({
      id: `conflict_${i}`,
      type: "conflict",
      severity: "MEDIUM",
      title: `Signal Conflict — ${c.timeframe}`,
      description: c.detail,
      time: now,
    });
  });

  if (prefs?.hftAlerts !== false && bot.bot_activity_score >= 0.6) {
    alerts.push({
      id: "bot_score",
      type: "bot",
      severity: "HIGH",
      title: `Elevated Bot Activity — ${ticker}`,
      description: `Bot activity score ${(bot.bot_activity_score * 100).toFixed(0)}% — treat signal with caution.`,
      time: now,
    });
  }

  return alerts;
}

export default function AlertSystem({ prediction = null, ticker = "" }) {
  const { preferences } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState("ALL");
  const [dismissed, setDismissed] = useState(new Set());

  useEffect(() => {
    if (prediction) {
      setAlerts(buildAlertsFromPrediction(prediction, ticker, preferences));
      setDismissed(new Set());
    } else {
      setAlerts([]);
    }
  }, [prediction, ticker, preferences]);

  const dismiss = useCallback((id) => {
    setDismissed((prev) => new Set([...prev, id]));
  }, []);

  const visibleAlerts = alerts.filter((a) => {
    if (dismissed.has(a.id)) return false;
    return filter === "ALL" || a.severity === filter;
  });

  return (
    <Card>
      <CardHeader
        title="Signal Alerts"
        subtitle={`${visibleAlerts.length} active`}
        icon={Bell}
        action={
          <div className="flex items-center gap-1">
            {["ALL", "CRITICAL", "HIGH", "MEDIUM"].map((f) => (
              <button
                key={f}
                id={`alert-filter-${f.toLowerCase()}`}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-2 py-1 text-xs rounded-md transition-colors ${
                  filter === f
                    ? "bg-neutral-800 text-neutral-100 border border-neutral-700"
                    : "text-neutral-400 hover:text-neutral-200"
                }`}
              >
                {f === "ALL" ? "All" : f}
              </button>
            ))}
          </div>
        }
      />

      <CardBody className="space-y-3">
        {visibleAlerts.length === 0 ? (
          <div className="flex items-center gap-2.5 p-3 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-300">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" aria-hidden="true" />
            <span>
              {prediction ? "No active alerts match the current filter." : "Run a prediction to check for alerts."}
            </span>
          </div>
        ) : (
          visibleAlerts.map((alert) => {
            const Icon =
              alert.type === "bot" ? Bot : alert.type === "ultimatum" ? ShieldAlert : AlertOctagon;
            return (
              <div
                key={alert.id}
                className="flex items-start gap-3 p-3.5 rounded-lg bg-neutral-950 border border-neutral-800"
              >
                <Icon className="w-4 h-4 text-neutral-300 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge tone={SEVERITY_TONE[alert.severity] || "neutral"}>{alert.severity}</Badge>
                    <span className="text-xs font-mono text-neutral-500">{alert.time}</span>
                  </div>
                  <p className="text-sm font-medium text-neutral-100">{alert.title}</p>
                  {alert.description && (
                    <p className="text-xs text-neutral-400 leading-relaxed">{alert.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(alert.id)}
                  aria-label={`Dismiss ${alert.title}`}
                  className="p-1 text-neutral-500 hover:text-neutral-200 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </CardBody>
    </Card>
  );
}
