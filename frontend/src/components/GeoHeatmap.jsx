import React, { useMemo, useState } from "react";
import { Globe2, AlertTriangle, TrendingUp, Radio, Info } from "lucide-react";

/* ─────────────────────────────────────────────────────────────────────────────
   SIMPLIFIED SVG WORLD CONTINENT PATHS (viewBox 0 0 1000 500)
   These are approximate simplified paths that give a recognizable world map.
   ───────────────────────────────────────────────────────────────────────────── */
const CONTINENTS = [
  // North America
  {
    id: "na", label: "N. America",
    d: "M 30 80 L 70 70 L 100 75 L 130 80 L 160 90 L 175 110 L 185 130 L 195 155 L 200 175 L 195 190 L 180 200 L 170 210 L 160 220 L 155 235 L 145 245 L 135 250 L 125 245 L 105 250 L 95 255 L 85 250 L 90 240 L 95 225 L 100 210 L 95 200 L 85 190 L 80 175 L 75 160 L 65 150 L 55 145 L 45 140 L 35 130 L 30 115 Z",
    fill: "rgba(30, 58, 138, 0.35)"
  },
  // Greenland
  {
    id: "gl", label: "Greenland",
    d: "M 145 35 L 175 30 L 195 38 L 205 50 L 210 62 L 200 68 L 185 65 L 170 62 L 155 58 L 145 50 Z",
    fill: "rgba(30, 58, 138, 0.20)"
  },
  // South America
  {
    id: "sa", label: "S. America",
    d: "M 185 265 L 205 258 L 225 260 L 240 270 L 255 285 L 268 305 L 275 325 L 278 350 L 275 370 L 265 385 L 255 395 L 245 400 L 232 402 L 220 395 L 210 380 L 205 365 L 200 345 L 195 320 L 190 300 L 185 285 Z",
    fill: "rgba(20, 83, 45, 0.30)"
  },
  // Europe
  {
    id: "eu", label: "Europe",
    d: "M 440 70 L 465 65 L 490 68 L 510 72 L 525 80 L 530 92 L 520 105 L 505 108 L 520 115 L 530 125 L 525 135 L 510 140 L 500 145 L 490 140 L 480 148 L 470 152 L 460 148 L 450 155 L 440 150 L 435 140 L 440 130 L 445 120 L 438 110 L 430 100 L 432 88 Z",
    fill: "rgba(30, 58, 138, 0.30)"
  },
  // Africa
  {
    id: "af", label: "Africa",
    d: "M 455 165 L 480 160 L 505 162 L 525 170 L 540 185 L 548 205 L 552 225 L 555 250 L 552 275 L 545 300 L 535 320 L 520 335 L 505 345 L 490 350 L 475 345 L 462 330 L 452 310 L 445 285 L 442 260 L 442 235 L 445 210 L 448 190 Z",
    fill: "rgba(120, 53, 15, 0.28)"
  },
  // Asia (main body)
  {
    id: "as", label: "Asia",
    d: "M 535 65 L 590 55 L 650 50 L 720 52 L 780 58 L 830 65 L 875 75 L 900 90 L 910 110 L 905 130 L 890 148 L 870 160 L 855 172 L 830 180 L 810 185 L 790 188 L 760 190 L 735 192 L 710 190 L 685 185 L 665 178 L 640 172 L 620 175 L 608 185 L 595 185 L 580 178 L 565 168 L 555 155 L 545 140 L 535 125 L 530 108 L 530 92 Z",
    fill: "rgba(55, 48, 163, 0.28)"
  },
  // Middle East
  {
    id: "me", label: "Middle East",
    d: "M 558 165 L 580 162 L 600 168 L 615 180 L 618 195 L 612 210 L 598 220 L 580 225 L 565 222 L 555 210 L 553 195 L 555 180 Z",
    fill: "rgba(120, 53, 15, 0.25)"
  },
  // South Asia / Indian subcontinent
  {
    id: "si", label: "South Asia",
    d: "M 640 178 L 665 175 L 688 180 L 700 192 L 705 210 L 700 228 L 688 240 L 672 248 L 658 245 L 645 235 L 638 220 L 636 205 Z",
    fill: "rgba(55, 48, 163, 0.22)"
  },
  // Southeast Asia
  {
    id: "sea", label: "SE Asia",
    d: "M 728 182 L 755 185 L 775 195 L 782 210 L 778 225 L 765 230 L 750 228 L 738 220 L 728 208 L 726 195 Z",
    fill: "rgba(55, 48, 163, 0.22)"
  },
  // Australia
  {
    id: "au", label: "Australia",
    d: "M 770 310 L 810 302 L 845 305 L 868 318 L 878 335 L 878 355 L 868 370 L 848 380 L 825 385 L 800 382 L 778 372 L 763 355 L 758 338 L 760 320 Z",
    fill: "rgba(20, 83, 45, 0.25)"
  },
  // Japan island group (simplified)
  {
    id: "jp", label: "Japan",
    d: "M 832 100 L 840 96 L 850 98 L 855 108 L 848 115 L 840 118 L 833 112 Z",
    fill: "rgba(55, 48, 163, 0.28)"
  },
  // UK island
  {
    id: "uk", label: "UK",
    d: "M 448 78 L 456 74 L 462 78 L 460 86 L 452 88 L 447 84 Z",
    fill: "rgba(30, 58, 138, 0.35)"
  },
];

/* ─────────────────────────────────────────────────────────────────────────────
   REGION → PIXEL POSITIONS on 1000×500 canvas
   ───────────────────────────────────────────────────────────────────────────── */
const REGION_MAP = {
  "russia":         { x: 680, y: 90,  label: "Russia" },
  "china":          { x: 755, y: 155, label: "China" },
  "united states":  { x: 130, y: 150, label: "USA" },
  "usa":            { x: 130, y: 150, label: "USA" },
  "ukraine":        { x: 555, y: 120, label: "Ukraine" },
  "iran":           { x: 600, y: 178, label: "Iran" },
  "north korea":    { x: 808, y: 130, label: "N.Korea" },
  "taiwan":         { x: 790, y: 168, label: "Taiwan" },
  "israel":         { x: 562, y: 178, label: "Israel" },
  "saudi arabia":   { x: 580, y: 200, label: "Saudi" },
  "india":          { x: 672, y: 200, label: "India" },
  "europe":         { x: 490, y: 100, label: "Europe" },
  "germany":        { x: 490, y: 108, label: "Germany" },
  "france":         { x: 475, y: 118, label: "France" },
  "japan":          { x: 842, y: 138, label: "Japan" },
  "turkey":         { x: 560, y: 138, label: "Turkey" },
  "pakistan":       { x: 640, y: 175, label: "Pakistan" },
  "venezuela":      { x: 218, y: 268, label: "Venezuela" },
  "syria":          { x: 572, y: 160, label: "Syria" },
  "iraq":           { x: 585, y: 170, label: "Iraq" },
  "libya":          { x: 490, y: 185, label: "Libya" },
  "yemen":          { x: 590, y: 215, label: "Yemen" },
  "brazil":         { x: 235, y: 325, label: "Brazil" },
  "united kingdom": { x: 452, y: 98,  label: "UK" },
  "uk":             { x: 452, y: 98,  label: "UK" },
  "canada":         { x: 118, y: 105, label: "Canada" },
  "south korea":    { x: 812, y: 148, label: "S.Korea" },
  "australia":      { x: 820, y: 348, label: "Australia" },
  "mexico":         { x: 138, y: 212, label: "Mexico" },
  "belarus":        { x: 555, y: 108, label: "Belarus" },
  "afghanistan":    { x: 640, y: 158, label: "Afghan" },
  "palestine":      { x: 560, y: 170, label: "Palestine" },
  "egypt":          { x: 542, y: 185, label: "Egypt" },
  "south africa":   { x: 502, y: 345, label: "S.Africa" },
  "ethiopia":       { x: 555, y: 238, label: "Ethiopia" },
  "nigeria":        { x: 470, y: 240, label: "Nigeria" },
};

const RISK_CONFIG = {
  CRITICAL: { fill: "#ef4444", ring: "rgba(239,68,68,0.3)", label: "rgba(255,180,180,1)", pulse: true,  r: 14 },
  HIGH:     { fill: "#f97316", ring: "rgba(249,115,22,0.25)", label: "rgba(255,200,150,1)", pulse: true,  r: 10 },
  MEDIUM:   { fill: "#eab308", ring: "rgba(234,179,8,0.20)", label: "rgba(250,230,100,1)", pulse: false, r: 7 },
  LOW:      { fill: "#22c55e", ring: "rgba(34,197,94,0.15)", label: "rgba(150,255,180,1)", pulse: false, r: 5 },
  NONE:     { fill: "#1e3a5f", ring: "transparent",           label: "#6b7280",             pulse: false, r: 3 },
};

/* Lat/Lon graticule lines (approximate, drawn as straight lines) */
const GRATICULE_LONS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
const GRATICULE_LATS = [60, 30, 0, -30, -60];

/* Convert approximate lat/lon → pixel for graticule only */
function latlon(lat, lon) {
  const x = ((lon + 180) / 360) * 1000;
  const y = ((90 - lat) / 180) * 500;
  return { x, y };
}

export default function GeoHeatmap({ geoData = [], hasPrediction = false }) {
  const [tooltip, setTooltip] = useState(null);
  const [hovered, setHovered] = useState(null);

  /* Merge incoming data with region positions */
  const regions = useMemo(() => {
    const dataMap = {};
    geoData.forEach((d) => {
      const key = d.country?.toLowerCase();
      if (key) dataMap[key] = d;
    });

    const seen = new Set();
    return Object.entries(REGION_MAP)
      .filter(([country]) => {
        const p = REGION_MAP[country];
        const posKey = `${p.x},${p.y}`;
        if (seen.has(posKey)) return false;
        seen.add(posKey);
        return true;
      })
      .map(([country, pos]) => {
        const data = dataMap[country];
        const riskLevel = data?.risk_level || "NONE";
        const cfg = RISK_CONFIG[riskLevel] || RISK_CONFIG.NONE;
        return {
          country, ...pos, riskLevel, cfg,
          mention_count: data?.mention_count || 0,
          risk_score: data?.risk_score || 0,
          sentiment: data?.sentiment_score || 0,
          articles: data?.articles || [],
        };
      });
  }, [geoData]);

  const hasData     = geoData.length > 0;
  const showOverlay = !hasData && !hasPrediction;
  const hotspots    = regions.filter(r => r.riskLevel !== "NONE").sort((a, b) => {
    const order = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
    return (order[b.riskLevel] || 0) - (order[a.riskLevel] || 0);
  }).slice(0, 8);

  const critCount   = regions.filter(r => r.riskLevel === "CRITICAL").length;
  const highCount   = regions.filter(r => r.riskLevel === "HIGH").length;

  return (
    <div className="card flex flex-col">
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <Globe2 className="w-4 h-4 text-blue-400" />
          <h3 className="font-semibold text-white">Geopolitical Risk Map</h3>
        </div>
        <div className="flex items-center gap-2">
          {critCount > 0 && (
            <span className="flex items-center gap-1 text-[10px] text-red-400 bg-red-400/10 border border-red-400/20 px-2 py-0.5 rounded-full">
              <AlertTriangle className="w-2.5 h-2.5" />
              {critCount} Critical
            </span>
          )}
          {highCount > 0 && (
            <span className="flex items-center gap-1 text-[10px] text-orange-400 bg-orange-400/10 border border-orange-400/20 px-2 py-0.5 rounded-full">
              <Radio className="w-2.5 h-2.5" />
              {highCount} High
            </span>
          )}
          {!hasData && (
            <span className="text-[10px] text-gray-600">No live data</span>
          )}
        </div>
      </div>

      {/* ── Map Canvas ── */}
      <div
        className="relative w-full overflow-hidden"
        style={{
          background: "linear-gradient(180deg, #020c1b 0%, #030f23 60%, #020c1b 100%)",
          paddingBottom: "52%",
        }}
      >
        <svg
          viewBox="0 0 1000 520"
          className="absolute inset-0 w-full h-full"
          style={{ display: "block" }}
        >
          {/* ── Ocean gradient background ── */}
          <defs>
            <radialGradient id="ocean-grad" cx="50%" cy="45%" r="65%">
              <stop offset="0%"   stopColor="#0a1628" stopOpacity="1" />
              <stop offset="100%" stopColor="#040c1a" stopOpacity="1" />
            </radialGradient>
            <radialGradient id="glow-red" cx="50%" cy="50%" r="50%">
              <stop offset="0%"   stopColor="#ef4444" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="glow-orange" cx="50%" cy="50%" r="50%">
              <stop offset="0%"   stopColor="#f97316" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
            </radialGradient>
            {/* Pulse animation filters */}
            <filter id="blur-sm">
              <feGaussianBlur stdDeviation="3" />
            </filter>
            <filter id="blur-md">
              <feGaussianBlur stdDeviation="6" />
            </filter>
          </defs>

          {/* Ocean background */}
          <rect x="0" y="0" width="1000" height="520" fill="url(#ocean-grad)" />

          {/* ── Graticule (lat/lon grid) ── */}
          {GRATICULE_LONS.map(lon => {
            const { x: x1, y: y1 } = latlon(90, lon);
            const { x: x2, y: y2 } = latlon(-90, lon);
            return (
              <line key={`lon${lon}`} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke="rgba(59,130,246,0.07)" strokeWidth="0.5" />
            );
          })}
          {GRATICULE_LATS.map(lat => {
            const { x: x1 } = latlon(lat, -180);
            const { x: x2 } = latlon(lat, 180);
            const { y } = latlon(lat, 0);
            return (
              <line key={`lat${lat}`} x1={x1} y1={y} x2={x2} y2={y}
                stroke={lat === 0 ? "rgba(59,130,246,0.15)" : "rgba(59,130,246,0.07)"}
                strokeWidth={lat === 0 ? "0.8" : "0.5"}
                strokeDasharray={lat === 0 ? "4,4" : "none"}
              />
            );
          })}

          {/* ── Continent shapes ── */}
          {CONTINENTS.map(c => (
            <path
              key={c.id}
              d={c.d}
              fill={c.fill}
              stroke="rgba(100,140,200,0.25)"
              strokeWidth="0.8"
            />
          ))}

          {/* ── Subtle ocean shimmer dots ── */}
          {Array.from({ length: 60 }, (_, i) => (
            <circle
              key={`ocean-dot-${i}`}
              cx={(i * 173 + 37) % 1000}
              cy={(i * 97 + 45) % 520}
              r="0.6"
              fill="rgba(59,130,246,0.08)"
            />
          ))}

          {/* ── Risk glow halos (rendered behind dots) ── */}
          {regions.filter(r => r.riskLevel === "CRITICAL" || r.riskLevel === "HIGH").map(r => (
            <circle
              key={`halo-${r.country}`}
              cx={r.x} cy={r.y}
              r={r.riskLevel === "CRITICAL" ? 40 : 28}
              fill={r.riskLevel === "CRITICAL" ? "url(#glow-red)" : "url(#glow-orange)"}
            />
          ))}

          {/* ── Region markers ── */}
          {regions.map((r) => {
            const { cfg, riskLevel } = r;
            const isHovered = hovered === r.country;
            const scale = isHovered ? 1.4 : 1;
            const isActive = riskLevel !== "NONE";

            return (
              <g
                key={r.country}
                transform={`translate(${r.x}, ${r.y})`}
                style={{ cursor: isActive ? "pointer" : "default" }}
                onMouseEnter={(e) => {
                  setHovered(r.country);
                  setTooltip({ r, x: e.clientX, y: e.clientY });
                }}
                onMouseLeave={() => { setHovered(null); setTooltip(null); }}
              >
                {/* Pulse ring for critical/high */}
                {cfg.pulse && (
                  <>
                    <circle r={cfg.r * 2.5 * scale} fill="none"
                      stroke={cfg.fill} strokeWidth="0.8" opacity="0.25">
                      <animate attributeName="r"
                        values={`${cfg.r * 1.5};${cfg.r * 3.5};${cfg.r * 1.5}`}
                        dur="2.5s" repeatCount="indefinite" />
                      <animate attributeName="opacity"
                        values="0.4;0;0.4" dur="2.5s" repeatCount="indefinite" />
                    </circle>
                    <circle r={cfg.r * 1.8 * scale} fill="none"
                      stroke={cfg.fill} strokeWidth="1" opacity="0.3">
                      <animate attributeName="r"
                        values={`${cfg.r};${cfg.r * 2.2};${cfg.r}`}
                        dur="2.5s" begin="0.8s" repeatCount="indefinite" />
                      <animate attributeName="opacity"
                        values="0.5;0;0.5" dur="2.5s" begin="0.8s" repeatCount="indefinite" />
                    </circle>
                  </>
                )}

                {/* Outer ring */}
                {isActive && (
                  <circle
                    r={cfg.r * scale + 3}
                    fill={cfg.ring}
                    stroke={cfg.fill}
                    strokeWidth="0.8"
                    opacity="0.5"
                  />
                )}

                {/* Main dot */}
                <circle
                  r={cfg.r * scale}
                  fill={cfg.fill}
                  opacity={riskLevel === "NONE" ? 0.25 : 0.9}
                  filter={isHovered ? "url(#blur-sm)" : undefined}
                />
                {isHovered && (
                  <circle r={cfg.r * scale} fill={cfg.fill} opacity="0.95" />
                )}

                {/* Label for HIGH+ */}
                {(riskLevel === "CRITICAL" || riskLevel === "HIGH") && (
                  <>
                    {/* Label background pill */}
                    <rect
                      x={-r.label.length * 2.8 - 3}
                      y={-cfg.r * scale - 12}
                      width={r.label.length * 5.6 + 6}
                      height={10}
                      rx="3"
                      fill="rgba(0,0,0,0.65)"
                      stroke={cfg.fill}
                      strokeWidth="0.5"
                      opacity="0.9"
                    />
                    <text
                      x="0"
                      y={-cfg.r * scale - 5}
                      fontSize="7"
                      fill={cfg.label}
                      textAnchor="middle"
                      fontFamily="'JetBrains Mono', monospace"
                      fontWeight="600"
                    >
                      {r.label}
                    </text>
                  </>
                )}

                {/* MEDIUM labels (smaller, no background) */}
                {riskLevel === "MEDIUM" && (
                  <text x="0" y={-cfg.r * scale - 4} fontSize="5.5"
                    fill={cfg.label} textAnchor="middle"
                    fontFamily="monospace" opacity="0.8">
                    {r.label}
                  </text>
                )}

                {/* Inner dot highlight */}
                {isActive && (
                  <circle r={cfg.r * scale * 0.35} fill="rgba(255,255,255,0.6)" />
                )}
              </g>
            );
          })}

          {/* ── Frame border ── */}
          <rect x="1" y="1" width="998" height="518" fill="none"
            stroke="rgba(59,130,246,0.15)" strokeWidth="1.5" rx="4" />
        </svg>

        {/* ── Empty-state overlay ── */}
        {showOverlay && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3"
            style={{ background: "rgba(2,12,27,0.7)", backdropFilter: "blur(2px)" }}>
            <Globe2 className="w-10 h-10 text-blue-400/30" />
            <p className="text-sm text-gray-500">Run a prediction to see live geopolitical risk overlay</p>
            <p className="text-[10px] text-gray-700">Regions will pulse based on news mention intensity</p>
          </div>
        )}

        {/* ── Tooltip (portal-style, fixed inside the card) ── */}
        {tooltip && tooltip.r.riskLevel !== "NONE" && (
          <div className="absolute z-50 pointer-events-none"
            style={{ left: "50%", top: 8, transform: "translateX(-50%)" }}>
            <div className="px-3 py-2 rounded-xl text-xs shadow-2xl"
              style={{
                background: "rgba(6,11,30,0.95)",
                border: `1px solid ${RISK_CONFIG[tooltip.r.riskLevel]?.fill}60`,
                backdropFilter: "blur(16px)",
                minWidth: 160,
              }}>
              <div className="flex items-center gap-2 mb-1.5">
                <div className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: RISK_CONFIG[tooltip.r.riskLevel]?.fill }} />
                <span className="font-bold text-white capitalize">{tooltip.r.label}</span>
                <span className="ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded"
                  style={{
                    color: RISK_CONFIG[tooltip.r.riskLevel]?.fill,
                    background: `${RISK_CONFIG[tooltip.r.riskLevel]?.fill}18`,
                  }}>
                  {tooltip.r.riskLevel}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                <span className="text-gray-500">Mentions</span>
                <span className="font-mono text-white">{tooltip.r.mention_count || "—"}</span>
                <span className="text-gray-500">Risk Score</span>
                <span className="font-mono text-white">{tooltip.r.risk_score ? `${(tooltip.r.risk_score * 100).toFixed(0)}%` : "—"}</span>
                <span className="text-gray-500">Sentiment</span>
                <span className={`font-mono ${tooltip.r.sentiment >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                  {tooltip.r.sentiment ? `${tooltip.r.sentiment > 0 ? "+" : ""}${tooltip.r.sentiment.toFixed(2)}` : "—"}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Legend + Hotspot panel ── */}
      <div className="px-5 py-3 border-t border-white/5 flex flex-wrap items-start gap-4">
        {/* Legend */}
        <div className="flex items-center gap-3 flex-wrap">
          {Object.entries(RISK_CONFIG).filter(([k]) => k !== "NONE").map(([level, cfg]) => (
            <div key={level} className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: cfg.fill, boxShadow: `0 0 5px ${cfg.fill}` }} />
              <span className="text-[10px] text-gray-500 capitalize">{level.toLowerCase()}</span>
            </div>
          ))}
          <span className="text-[10px] text-gray-700 ml-1">· hover for details</span>
        </div>

        {/* Hotspot tags */}
        {hotspots.length > 0 && (
          <div className="flex flex-wrap gap-1.5 flex-1 justify-end">
            {hotspots.map((r) => {
              const cfg = RISK_CONFIG[r.riskLevel];
              return (
                <span key={r.country}
                  className="text-[10px] px-2 py-0.5 rounded-full font-mono capitalize flex items-center gap-1"
                  style={{
                    color: cfg.fill,
                    borderColor: `${cfg.fill}40`,
                    backgroundColor: `${cfg.fill}12`,
                    border: `1px solid ${cfg.fill}35`,
                  }}>
                  {cfg.pulse && (
                    <span className="w-1 h-1 rounded-full inline-block"
                      style={{ backgroundColor: cfg.fill }} />
                  )}
                  {r.label}
                  {r.mention_count > 0 && ` ·${r.mention_count}x`}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
