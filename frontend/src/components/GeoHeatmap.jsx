import React, { useMemo, useState } from "react";
import { Globe2 } from "lucide-react";
import { Card, CardHeader, CardBody } from "./ui/Card";
import { Badge } from "./ui/Badge";

const CONTINENTS = [
  { id: "na", d: "M 30 80 L 70 70 L 130 80 L 175 110 L 200 175 L 160 220 L 135 250 L 95 255 L 80 175 L 35 130 Z" },
  { id: "sa", d: "M 185 265 L 225 260 L 268 305 L 278 350 L 245 400 L 210 380 L 195 320 Z" },
  { id: "eu", d: "M 440 70 L 510 72 L 530 125 L 480 148 L 440 150 L 430 100 Z" },
  { id: "af", d: "M 455 165 L 525 170 L 555 250 L 520 335 L 475 345 L 442 260 Z" },
  { id: "as", d: "M 535 65 L 650 50 L 780 58 L 900 90 L 890 148 L 760 190 L 620 175 L 545 140 Z" },
  { id: "me", d: "M 558 165 L 615 180 L 598 220 L 555 210 Z" },
  { id: "si", d: "M 640 178 L 700 192 L 688 240 L 645 235 Z" },
  { id: "au", d: "M 770 310 L 845 305 L 878 355 L 825 385 L 763 355 Z" },
];

const REGION_MAP = {
  "russia": { x: 680, y: 90, label: "Russia" },
  "china": { x: 755, y: 155, label: "China" },
  "united states": { x: 130, y: 150, label: "USA" },
  "usa": { x: 130, y: 150, label: "USA" },
  "ukraine": { x: 555, y: 120, label: "Ukraine" },
  "iran": { x: 600, y: 178, label: "Iran" },
  "taiwan": { x: 790, y: 168, label: "Taiwan" },
  "israel": { x: 562, y: 178, label: "Israel" },
  "saudi arabia": { x: 580, y: 200, label: "Saudi" },
  "india": { x: 672, y: 200, label: "India" },
  "europe": { x: 490, y: 100, label: "Europe" },
  "germany": { x: 490, y: 108, label: "Germany" },
  "japan": { x: 842, y: 138, label: "Japan" },
  "united kingdom": { x: 452, y: 98, label: "UK" },
  "uk": { x: 452, y: 98, label: "UK" },
  "brazil": { x: 235, y: 325, label: "Brazil" },
  "australia": { x: 820, y: 348, label: "Australia" },
};

const RISK_STYLE = {
  CRITICAL: { fill: "#ef4444", r: 10, tone: "negative" },
  HIGH:     { fill: "#f97316", r: 8,  tone: "warning" },
  MEDIUM:   { fill: "#eab308", r: 6,  tone: "warning" },
  LOW:      { fill: "#10b981", r: 5,  tone: "positive" },
  NONE:     { fill: "#3f3f46", r: 3,  tone: "neutral" },
};

export default function GeoHeatmap({ geoData = [], hasPrediction = false }) {
  const [selected, setSelected] = useState(null);

  const regions = useMemo(() => {
    const dataMap = {};
    geoData.forEach((d) => {
      const key = d.country?.toLowerCase();
      if (key) dataMap[key] = d;
    });

    const seen = new Set();
    return Object.entries(REGION_MAP)
      .filter(([, pos]) => {
        const key = `${pos.x},${pos.y}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map(([country, pos]) => {
        const data = dataMap[country];
        const riskLevel = data?.risk_level || "NONE";
        return {
          country,
          ...pos,
          riskLevel,
          cfg: RISK_STYLE[riskLevel] || RISK_STYLE.NONE,
          mention_count: data?.mention_count || 0,
          risk_score: data?.risk_score || 0,
          sentiment: data?.sentiment_score || 0,
        };
      });
  }, [geoData]);

  const hotspots = regions
    .filter((r) => r.riskLevel !== "NONE")
    .sort((a, b) => b.mention_count - a.mention_count)
    .slice(0, 8);

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Geopolitical Risk Map"
        subtitle={geoData.length > 0 ? `${hotspots.length} active regions` : "No regional exposure flagged"}
        icon={Globe2}
      />

      <CardBody className="space-y-4">
        <div className="relative w-full rounded-lg border border-neutral-800 bg-neutral-950 overflow-hidden">
          <svg viewBox="0 0 1000 440" className="w-full h-auto block" role="img" aria-label="Geopolitical risk world map">
            {CONTINENTS.map((c) => (
              <path key={c.id} d={c.d} fill="#18181b" stroke="#27272a" strokeWidth="1" />
            ))}
            {regions.map((r) => (
              <g
                key={r.country}
                transform={`translate(${r.x}, ${r.y})`}
                onMouseEnter={() => r.riskLevel !== "NONE" && setSelected(r)}
                onMouseLeave={() => setSelected(null)}
                className={r.riskLevel !== "NONE" ? "cursor-pointer" : ""}
              >
                <circle r={r.cfg.r} fill={r.cfg.fill} opacity={r.riskLevel === "NONE" ? 0.35 : 0.9} />
                {r.riskLevel !== "NONE" && (
                  <text
                    y={-r.cfg.r - 5}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#e4e4e7"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {r.label}
                  </text>
                )}
              </g>
            ))}
          </svg>

          {!geoData.length && !hasPrediction && (
            <div className="absolute inset-0 flex items-center justify-center bg-neutral-950/75 text-xs text-neutral-400">
              Run a prediction to map country-level risk mentions.
            </div>
          )}

          {selected && (
            <div className="absolute top-3 left-3 px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-700 text-xs space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-neutral-100">{selected.label}</span>
                <Badge tone={selected.cfg.tone}>{selected.riskLevel}</Badge>
              </div>
              <p className="text-neutral-400 font-mono">
                Mentions: {selected.mention_count} · Sentiment: {selected.sentiment.toFixed(2)}
              </p>
            </div>
          )}
        </div>

        {hotspots.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {hotspots.map((r) => (
              <Badge key={r.country} tone={r.cfg.tone} className="font-mono">
                {r.label} ({r.mention_count})
              </Badge>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
