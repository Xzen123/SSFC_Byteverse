import React, { useEffect, useState } from "react";
import { TrendingUp, TrendingDown, Minus, Shield } from "lucide-react";
import { fetchSectorPredictions } from "../services/api";
import { Card, CardHeader, CardBody } from "./ui/Card";
import { ErrorBanner } from "./ui/StatusState";

function TrendIcon({ trend }) {
  if (trend === "UP") return <TrendingUp className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />;
  if (trend === "DOWN") return <TrendingDown className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />;
  return <Minus className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />;
}

function PctCell({ value, highlight = false }) {
  if (!value) return <span className="text-neutral-500 text-xs font-mono">—</span>;
  const isPos = value.startsWith("+");
  const isNeg = value.startsWith("-");
  const color = isPos ? "text-emerald-400" : isNeg ? "text-red-400" : "text-amber-400";
  return (
    <span className={`font-mono tabular-nums ${color} ${highlight ? "text-sm font-semibold" : "text-xs"}`}>
      {value}
    </span>
  );
}

export default function SectorPredictions() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    fetchSectorPredictions()
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sectors = data?.sectors || [];

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="24h Sector Outlook"
        subtitle="Live news-weighted projections"
        icon={Shield}
      />
      <CardBody className="p-0">
        {loading && (
          <div className="p-6 space-y-2.5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-9 rounded-lg bg-neutral-800/70 animate-pulse" />
            ))}
          </div>
        )}

        {error && !loading && (
          <div className="p-6">
            <ErrorBanner title="Sector feed unavailable" message={error} />
          </div>
        )}

        {!loading && !error && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-800 text-xs font-medium text-neutral-400">
                  <th scope="col" className="px-6 py-2.5">Sector</th>
                  <th scope="col" className="px-3 py-2.5 text-right">1h</th>
                  <th scope="col" className="px-3 py-2.5 text-right">4h</th>
                  <th scope="col" className="px-3 py-2.5 text-right">24h</th>
                  <th scope="col" className="px-6 py-2.5 text-right">Conf.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/70">
                {sectors.map((sector) => (
                  <tr key={sector.sector} className="hover:bg-neutral-800/30 transition-colors">
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2">
                        <TrendIcon trend={sector.trend} />
                        <span className="text-sm text-neutral-100 font-medium">{sector.sector}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <PctCell value={sector["1h"]} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <PctCell value={sector["4h"]} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <PctCell value={sector["24h"]} highlight />
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-xs font-medium text-neutral-200">
                      {sector.conf ?? 0}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
