import React, { useState, useEffect, useCallback } from "react";
import { Bell, BotIcon, AlertOctagon, ShieldAlert, CheckCircle2, X } from "lucide-react";

const SEVERITY_CONFIG = {
  CRITICAL: { bg: "bg-red-500/10", border: "border-red-500/30", text: "text-red-400", badge: "bg-red-500/20 text-red-400 border-red-500/30" },
  HIGH:     { bg: "bg-orange-500/10", border: "border-orange-500/30", text: "text-orange-400", badge: "bg-orange-500/20 text-orange-400 border-orange-500/30" },
  MEDIUM:   { bg: "bg-amber-500/10", border: "border-amber-500/30", text: "text-amber-400", badge: "bg-amber-500/20 text-amber-400 border-amber-500/30" },
  LOW:      { bg: "bg-blue-500/10", border: "border-blue-500/30", text: "text-blue-400", badge: "bg-blue-500/20 text-blue-400 border-blue-500/30" },
};

function AlertCard({ alert, onDismiss }) {
  const cfg = SEVERITY_CONFIG[alert.severity] || SEVERITY_CONFIG.LOW;
  const Icon = alert.type === "bot" ? BotIcon : alert.type === "ultimatum" ? ShieldAlert : AlertOctagon;

  return (
    <div className={`flex items-start gap-3 p-3 rounded-xl border ${cfg.bg} ${cfg.border} animate-float-up`}>
      <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${cfg.bg} border ${cfg.border}`}>
        <Icon className={`w-3.5 h-3.5 ${cfg.text}`} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className={`text-[10px] px-1.5 py-0.5 rounded border font-mono font-bold ${cfg.badge}`}>
            {alert.severity}
          </span>
          <span className="text-[10px] text-gray-600 font-mono">{alert.time}</span>
        </div>
        <p className="text-xs font-medium text-gray-200">{alert.title}</p>
        {alert.description && (
          <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">{alert.description}</p>
        )}
      </div>
      <button
        onClick={() => onDismiss(alert.id)}
        className="text-gray-700 hover:text-gray-400 transition-colors flex-shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// Convert prediction result → alerts
function buildAlertsFromPrediction(prediction, ticker) {
  const alerts = [];
  const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  if (!prediction) return alerts;

  // Bot detection alerts
  const bot = prediction.bot_detection || {};
  if (bot.spike_detected) {
    bot.hft_alerts?.slice(0, 3).forEach((a, i) => {
      alerts.push({
        id: `bot_${i}`,
        type: "bot",
        severity: a.severity || "HIGH",
        title: a.type === "front-running"
          ? `⚡ HFT Front-Running Detected — ${ticker}`
          : `Volume Anomaly — ${ticker}`,
        description: a.description || `Volume spike: z-score ${a.z_score} (${a.type})`,
        time: now,
      });
    });
  }

  // Ultimatum alerts
  const ult = prediction.ultimatum || {};
  if (ult.detected_count > 0) {
    alerts.push({
      id: "ultimatum_0",
      type: "ultimatum",
      severity: ult.top_severity || "HIGH",
      title: `🌐 Geopolitical Ultimatum Detected`,
      description: `${ult.detected_count} post(s) contain ultimatum language — patterns: ${
        ult.patterns_matched?.join(", ") || "detected"
      }`,
      time: now,
    });
  }

  // Conflict alerts
  prediction.conflicts?.forEach((c, i) => {
    alerts.push({
      id: `conflict_${i}`,
      type: "conflict",
      severity: "MEDIUM",
      title: `Signal Conflict — ${c.timeframe} Timeframe`,
      description: c.detail,
      time: now,
    });
  });

  // Bot score warning
  if (bot.bot_activity_score >= 0.6) {
    alerts.push({
      id: "bot_score",
      type: "bot",
      severity: "HIGH",
      title: `Algorithm Activity Warning — ${ticker}`,
      description: `Bot activity score: ${(bot.bot_activity_score * 100).toFixed(0)}% — signal may be artificially inflated`,
      time: now,
    });
  }

  return alerts;
}

export default function AlertSystem({ prediction = null, ticker = "" }) {
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState("ALL");
  const [dismissed, setDismissed] = useState(new Set());

  // Build alerts from prediction data
  useEffect(() => {
    if (prediction) {
      const newAlerts = buildAlertsFromPrediction(prediction, ticker);
      setAlerts(newAlerts);
      setDismissed(new Set());
    }
  }, [prediction, ticker]);

  const dismiss = useCallback((id) => {
    setDismissed((prev) => new Set([...prev, id]));
  }, []);

  const visibleAlerts = alerts.filter((a) => {
    if (dismissed.has(a.id)) return false;
    if (filter === "ALL") return true;
    return a.severity === filter;
  });

  const FILTERS = ["ALL", "CRITICAL", "HIGH", "MEDIUM"];

  const hasCritical = alerts.some((a) => a.severity === "CRITICAL");
  const hasHigh = alerts.some((a) => a.severity === "HIGH");

  return (
    <div className="glass-card p-6 space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative">
          <Bell className="w-4 h-4 text-primary-400" />
          {(hasCritical || hasHigh) && (
            <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full animate-pulse" />
          )}
        </div>
        <h3 className="text-sm font-semibold text-gray-300">Alert System</h3>
        <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-primary-500/10 text-primary-400 border border-primary-500/20 font-mono">
          {visibleAlerts.length} active
        </span>
        <div className="ml-auto flex gap-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              id={`alert-filter-${f.toLowerCase()}`}
              onClick={() => setFilter(f)}
              className={`text-[10px] px-2 py-0.5 rounded-lg transition-all ${
                filter === f
                  ? "bg-primary-600/80 text-white"
                  : "text-gray-600 hover:text-gray-400 bg-white/[0.03]"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
        {visibleAlerts.length === 0 ? (
          <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/15">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <p className="text-xs text-emerald-400">
              {prediction
                ? "No alerts detected — signal appears organic"
                : "Run a prediction to see real-time alerts"}
            </p>
          </div>
        ) : (
          visibleAlerts.map((a) => (
            <AlertCard key={a.id} alert={a} onDismiss={dismiss} />
          ))
        )}
      </div>
    </div>
  );
}
