import React, { useEffect, useState } from "react";
import { TrendingUp, TrendingDown, Minus, Shield } from "lucide-react";
import { fetchSectorPredictions } from "../services/api";

const SECTOR_COLORS = {
  "Defense Stocks": { bar: "#ef4444", glow: "rgba(239,68,68,0.15)" },
  "Oil / Energy":   { bar: "#f97316", glow: "rgba(249,115,22,0.15)" },
  "Gold (XAU)":     { bar: "#eab308", glow: "rgba(234,179,8,0.15)" },
  "Crypto (BTC)":   { bar: "#a855f7", glow: "rgba(168,85,247,0.15)" },
  "S&P 500":        { bar: "#22c55e", glow: "rgba(34,197,94,0.15)" },
  "USD/JPY":        { bar: "#6b7280", glow: "rgba(107,114,128,0.15)" },
};

function TrendIcon({ trend }) {
  if (trend === "UP") return <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />;
  if (trend === "DOWN") return <TrendingDown className="w-3.5 h-3.5 text-red-400" />;
  return <Minus className="w-3.5 h-3.5 text-amber-400" />;
}

function PctCell({ value, highlight = false }) {
  if (!value) return <span className="text-gray-600 text-xs font-mono">—</span>;
  const isPos = value.startsWith("+");
  const isNeg = value.startsWith("-");
  const colorClass = isPos ? "text-emerald-400" : isNeg ? "text-red-400" : "text-amber-400";
  return (
    <span className={`text-xs font-mono font-bold ${colorClass} ${highlight ? "text-sm" : ""}`}>
      {value}
    </span>
  );
}

export default function SectorPredictions() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchSectorPredictions()
      .then((d) => setData(d))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2 mb-5">
        <Shield className="w-4 h-4 text-primary-400" />
        <h3 className="text-sm font-semibold text-gray-300">24h Sector Predictions</h3>
        <span className="ml-auto text-[10px] text-gray-600 font-mono">Live Example · SSFC Engine</span>
      </div>

      {loading && (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="skeleton h-10 w-full rounded-lg" />
          ))}
        </div>
      )}

      {error && (
        <p className="text-xs text-red-400/70 text-center py-4">
          Could not load sector data — ML service may be offline
        </p>
      )}

      {data && !loading && (
        <div className="overflow-x-auto">
          {/* Header */}
          <div className="grid grid-cols-[1fr_72px_72px_80px_52px] gap-x-2 px-3 pb-2 border-b border-white/5">
            <span className="text-[10px] text-gray-600 uppercase tracking-wider">SECTOR</span>
            <span className="text-[10px] text-gray-600 uppercase tracking-wider text-right">1h</span>
            <span className="text-[10px] text-gray-600 uppercase tracking-wider text-right">4h</span>
            <span className="text-[10px] text-gray-600 uppercase tracking-wider text-right font-bold">24h</span>
            <span className="text-[10px] text-gray-600 uppercase tracking-wider text-right">CONF</span>
          </div>

          {/* Rows */}
          <div className="pt-1 space-y-0.5">
            {data.sectors.map((sector, i) => {
              const colors = SECTOR_COLORS[sector.sector] || { bar: "#6b7280", glow: "rgba(107,114,128,0.15)" };
              return (
                <div
                  key={sector.sector}
                  className="grid grid-cols-[1fr_72px_72px_80px_52px] gap-x-2 items-center px-3 py-2.5 rounded-lg hover:bg-white/[0.03] transition-all group cursor-default animate-float-up"
                  style={{ animationDelay: `${i * 50}ms` }}
                >
                  {/* Sector name + color bar */}
                  <div className="flex items-center gap-2.5">
                    <div className="w-1 h-6 rounded-full flex-shrink-0" style={{ backgroundColor: colors.bar }} />
                    <div>
                      <p className="text-xs font-medium text-gray-200">{sector.sector}</p>
                      <div className="flex items-center gap-1 mt-0.5">
                        <TrendIcon trend={sector.trend} />
                      </div>
                    </div>
                  </div>

                  {/* % cells */}
                  <div className="text-right"><PctCell value={sector["1h"]} /></div>
                  <div className="text-right"><PctCell value={sector["4h"]} /></div>
                  <div
                    className="text-right px-1.5 py-0.5 rounded"
                    style={{ backgroundColor: colors.glow }}
                  >
                    <PctCell value={sector["24h"]} highlight />
                  </div>

                  {/* Confidence */}
                  <div className="text-right">
                    <span className={`text-xs font-bold font-mono ${
                      sector.conf >= 80 ? "text-emerald-400" :
                      sector.conf >= 65 ? "text-amber-400" : "text-red-400"
                    }`}>
                      {sector.conf}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
