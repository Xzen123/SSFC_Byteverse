import React, { useMemo, useState } from "react";
import { getSymbol } from "../utils/currency";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { Line, Bar } from "react-chartjs-2";
import { BarChart2, TrendingUp, Activity, CandlestickChart } from "lucide-react";

ChartJS.register(
  CategoryScale, LinearScale, PointElement, LineElement,
  BarElement, Title, Tooltip, Legend, Filler
);

/* ── Technical indicators ────────────────────────────────────────────────── */
function computeRSI(closes, period = 14) {
  const rsi = new Array(closes.length).fill(null);
  if (closes.length < period + 1) return rsi;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gains += d; else losses -= d;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  rsi[period] = 100 - 100 / (1 + avgGain / (avgLoss || 1e-9));
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + (d > 0 ? d : 0)) / period;
    avgLoss = (avgLoss * (period - 1) + (d < 0 ? -d : 0)) / period;
    rsi[i] = 100 - 100 / (1 + avgGain / (avgLoss || 1e-9));
  }
  return rsi;
}

function computeEMA(data, period) {
  const k = 2 / (period + 1);
  const ema = new Array(data.length).fill(null);
  let first = data.slice(0, period).filter(v => v !== null);
  if (first.length < period) return ema;
  ema[period - 1] = first.reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < data.length; i++) {
    if (data[i] === null) { ema[i] = ema[i - 1]; continue; }
    ema[i] = data[i] * k + ema[i - 1] * (1 - k);
  }
  return ema;
}

function computeMACD(closes) {
  const ema12 = computeEMA(closes, 12);
  const ema26 = computeEMA(closes, 26);
  const macd  = closes.map((_, i) =>
    ema12[i] !== null && ema26[i] !== null ? ema12[i] - ema26[i] : null
  );
  const signal   = computeEMA(macd.map(v => v ?? 0), 9);
  const histogram = macd.map((m, i) =>
    m !== null && signal[i] !== null ? m - signal[i] : null
  );
  return { macd, signal, histogram };
}

function computeBB(closes, period = 20) {
  return closes.map((_, i) => {
    if (i < period - 1) return { upper: null, lower: null, mid: null };
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / period;
    const std  = Math.sqrt(slice.reduce((a, b) => a + (b - mean) ** 2, 0) / period);
    return { upper: mean + 2 * std, lower: mean - 2 * std, mid: mean };
  });
}

/* ── Candlestick bars (SVG overlay on chart canvas) ─────────────────────── */
function CandlestickSVG({ slice, width, height, paddingL = 55, paddingR = 10, paddingTop = 10, paddingBot = 20 }) {
  const opens  = slice.map(p => p.open  ?? p.close);
  const highs  = slice.map(p => p.high  ?? p.close);
  const lows   = slice.map(p => p.low   ?? p.close);
  const closes = slice.map(p => p.close);

  const allPrices = [...highs, ...lows].filter(Boolean);
  const minP = Math.min(...allPrices);
  const maxP = Math.max(...allPrices);
  const range = maxP - minP || 1;

  const chartW = width - paddingL - paddingR;
  const chartH = height - paddingTop - paddingBot;
  const n = slice.length;
  const barW = Math.max(2, (chartW / n) * 0.55);
  const gap  = chartW / n;

  const toY = (price) => paddingTop + chartH - ((price - minP) / range) * chartH;
  const toX = (i) => paddingL + i * gap + gap / 2;

  return (
    <svg
      width={width} height={height}
      style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }}
    >
      {slice.map((p, i) => {
        const o = opens[i], h = highs[i], l = lows[i], c = closes[i];
        if (!o || !c) return null;
        const isUp = c >= o;
        const color = isUp ? "#10b981" : "#ef4444";
        const bodyTop = toY(Math.max(o, c));
        const bodyBot = toY(Math.min(o, c));
        const bodyH   = Math.max(1, bodyBot - bodyTop);
        const x       = toX(i);
        return (
          <g key={i}>
            {/* Wick */}
            <line x1={x} y1={toY(h)} x2={x} y2={toY(l)}
              stroke={color} strokeWidth="1" opacity="0.8" />
            {/* Body */}
            <rect x={x - barW / 2} y={bodyTop} width={barW} height={bodyH}
              fill={isUp ? "rgba(16,185,129,0.75)" : "rgba(239,68,68,0.75)"}
              stroke={color} strokeWidth="0.5" rx="0.5" />
          </g>
        );
      })}
    </svg>
  );
}

/* ── Tab button ──────────────────────────────────────────────────────────── */
function TabBtn({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`text-[10px] px-2.5 py-1 rounded-lg font-medium transition-all ${
        active
          ? "bg-blue-500/20 text-blue-300 border border-blue-500/30"
          : "text-gray-600 hover:text-gray-400 border border-transparent"
      }`}
    >
      {label}
    </button>
  );
}

/* ── Main component ──────────────────────────────────────────────────────── */
export default function StockChart({ priceHistory = [], ticker = "", currency = "USD" }) {
  const [view, setView]   = useState("candle");   // candle | rsi | macd
  const [range, setRange] = useState(48);          // data points to show

  const sym = getSymbol(currency);

  const data = useMemo(() => {
    if (!priceHistory.length) return null;
    const slice  = priceHistory.slice(-range);
    const labels = slice.map((p) => {
      const d = new Date(p.timestamp);
      return d.toLocaleString([], {
        month: "short", day: "numeric",
        hour: "2-digit", minute: "2-digit", hour12: false,
      });
    });
    const closes  = slice.map(p => p.close);
    const volumes = slice.map(p => p.volume ?? 0);
    const first = closes[0], last = closes[closes.length - 1];
    const isUp = last >= first;
    const changePct = ((last - first) / (first || 1) * 100).toFixed(2);

    const rsi      = computeRSI(closes);
    const bb       = computeBB(closes);
    const { macd, signal, histogram } = computeMACD(closes);

    return { slice, labels, closes, volumes, isUp, changePct, rsi, bb, macd, signal, histogram };
  }, [priceHistory, range]);

  if (!data) {
    return (
      <div className="glass-card p-6 flex flex-col items-center justify-center h-64 gap-3">
        <BarChart2 className="w-8 h-8 text-gray-700" />
        <p className="text-gray-500 text-sm">No price data available</p>
      </div>
    );
  }

  const { slice, labels, closes, volumes, isUp, changePct, rsi, bb, macd, signal, histogram } = data;

  /* ── Price + BB chart ── */
  const priceChartData = {
    labels,
    datasets: [
      {
        label: "Price",
        data: closes,
        borderColor: isUp ? "#10b981" : "#ef4444",
        backgroundColor: isUp ? "rgba(16,185,129,0.04)" : "rgba(239,68,68,0.04)",
        borderWidth: 1.5,
        fill: true,
        tension: 0.2,
        pointRadius: 0,
        pointHoverRadius: 4,
        order: 3,
      },
      {
        label: "BB Upper",
        data: bb.map(b => b.upper),
        borderColor: "rgba(99,102,241,0.35)",
        borderWidth: 1,
        borderDash: [3, 3],
        fill: false,
        pointRadius: 0,
        tension: 0.3,
        order: 2,
      },
      {
        label: "BB Lower",
        data: bb.map(b => b.lower),
        borderColor: "rgba(99,102,241,0.35)",
        borderWidth: 1,
        borderDash: [3, 3],
        fill: "-1",
        backgroundColor: "rgba(99,102,241,0.04)",
        pointRadius: 0,
        tension: 0.3,
        order: 1,
      },
      {
        label: "BB Mid",
        data: bb.map(b => b.mid),
        borderColor: "rgba(99,102,241,0.20)",
        borderWidth: 0.8,
        fill: false,
        pointRadius: 0,
        tension: 0.3,
        order: 0,
      },
    ],
  };

  const rsiChartData = {
    labels,
    datasets: [
      {
        label: "RSI(14)",
        data: rsi,
        borderColor: "#a78bfa",
        borderWidth: 2,
        fill: false,
        pointRadius: 0,
        tension: 0.3,
        spanGaps: true,
      },
    ],
  };

  const macdChartData = {
    labels,
    datasets: [
      {
        label: "MACD",
        data: macd,
        borderColor: "#60a5fa",
        borderWidth: 1.5,
        fill: false,
        pointRadius: 0,
        tension: 0.3,
        spanGaps: true,
        order: 2,
      },
      {
        label: "Signal",
        data: signal,
        borderColor: "#f472b6",
        borderWidth: 1.5,
        fill: false,
        pointRadius: 0,
        tension: 0.3,
        spanGaps: true,
        order: 1,
      },
      {
        label: "Histogram",
        data: histogram,
        type: "bar",
        backgroundColor: histogram.map(h =>
          h === null ? "transparent" : h >= 0 ? "rgba(16,185,129,0.4)" : "rgba(239,68,68,0.4)"
        ),
        borderColor: "transparent",
        order: 0,
      },
    ],
  };

  const baseOpts = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 250 },
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "rgba(6,11,30,0.96)",
        borderColor: "rgba(59,130,246,0.25)",
        borderWidth: 1,
        titleColor: "#6b7280",
        bodyColor: "#e5e7eb",
        padding: 10,
        callbacks: {},
      },
    },
    scales: {
      x: {
        grid: { color: "rgba(255,255,255,0.025)", drawBorder: false },
        ticks: {
          color: "#374151",
          maxTicksLimit: 7,
          maxRotation: 0,
          font: { size: 9, family: "JetBrains Mono" },
        },
      },
      y: {
        position: "right",
        grid: { color: "rgba(255,255,255,0.03)", drawBorder: false },
        ticks: {
          color: "#6b7280",
          font: { size: 10, family: "JetBrains Mono" },
        },
      },
    },
  };

  const priceOpts = {
    ...baseOpts,
    plugins: {
      ...baseOpts.plugins,
      tooltip: {
        ...baseOpts.plugins.tooltip,
        callbacks: {
          label: (ctx) => {
            if (ctx.dataset.label === "Price")
              return ` ${sym}${ctx.parsed.y.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            return null;
          },
        },
      },
    },
    scales: {
      ...baseOpts.scales,
      y: {
        ...baseOpts.scales.y,
        ticks: {
          ...baseOpts.scales.y.ticks,
          callback: (v) => `${sym}${Number(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`,
        },
      },
    },
  };

  const rsiOpts = {
    ...baseOpts,
    plugins: {
      ...baseOpts.plugins,
      annotation: undefined,
    },
    scales: {
      ...baseOpts.scales,
      y: {
        ...baseOpts.scales.y,
        min: 0, max: 100,
        ticks: {
          ...baseOpts.scales.y.ticks,
          callback: (v) => `${v}`,
          stepSize: 25,
        },
      },
    },
  };

  const macdOpts = {
    ...baseOpts,
    scales: {
      ...baseOpts.scales,
      y: {
        ...baseOpts.scales.y,
        ticks: { ...baseOpts.scales.y.ticks, callback: (v) => v.toFixed(2) },
      },
    },
  };

  /* ── Current metrics ── */
  const lastClose = closes[closes.length - 1];
  const lastRSI   = rsi.filter(Boolean).at(-1) ?? 50;
  const lastMACDH = histogram.filter(v => v !== null).at(-1) ?? 0;

  return (
    <div className="glass-card flex flex-col overflow-hidden">
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-blue-400" />
          <h3 className="font-semibold text-white">{ticker}</h3>
          <span className="text-sm font-mono font-bold text-white">
            {sym}{lastClose?.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </span>
          <span className={`text-xs font-mono px-1.5 py-0.5 rounded ${
            isUp ? "text-emerald-400 bg-emerald-400/10" : "text-red-400 bg-red-400/10"
          }`}>
            {isUp ? "▲" : "▼"} {Math.abs(changePct)}%
          </span>
        </div>

        {/* Metric pills */}
        <div className="flex items-center gap-2">
          {/* RSI pill */}
          <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
            lastRSI > 70
              ? "text-red-400 border-red-400/30 bg-red-400/10"
              : lastRSI < 30
              ? "text-emerald-400 border-emerald-400/30 bg-emerald-400/10"
              : "text-gray-500 border-white/10"
          }`}>
            RSI {lastRSI?.toFixed(0) ?? "—"}
          </span>
          {/* MACD pill */}
          <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
            lastMACDH >= 0
              ? "text-emerald-400 border-emerald-400/30 bg-emerald-400/10"
              : "text-red-400 border-red-400/30 bg-red-400/10"
          }`}>
            MACD {lastMACDH >= 0 ? "▲" : "▼"}
          </span>
        </div>
      </div>

      {/* ── Toolbar ── */}
      <div className="flex items-center justify-between px-5 py-2 border-b border-white/5">
        <div className="flex items-center gap-1">
          <TabBtn label="Candles + BB" active={view === "candle"} onClick={() => setView("candle")} />
          <TabBtn label="RSI(14)" active={view === "rsi"} onClick={() => setView("rsi")} />
          <TabBtn label="MACD" active={view === "macd"} onClick={() => setView("macd")} />
        </div>
        <div className="flex items-center gap-1">
          {[24, 48, 72, 120].map(r => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`text-[10px] px-2 py-0.5 rounded font-mono transition-all ${
                range === r
                  ? "text-blue-300 bg-blue-500/20"
                  : "text-gray-600 hover:text-gray-400"
              }`}
            >
              {r}h
            </button>
          ))}
        </div>
      </div>

      {/* ── Chart area ── */}
      <div className="px-4 pb-4 pt-2">
        {/* Price + Candlestick */}
        {view === "candle" && (
          <div className="relative" style={{ height: 240 }}>
            <Line data={priceChartData} options={priceOpts} />
            {/* Candlestick SVG overlay */}
            <div className="absolute inset-0 overflow-hidden" style={{ pointerEvents: "none" }}>
              <CandlestickSVG
                slice={slice}
                width={600} height={240}
                paddingL={55} paddingR={10}
                paddingTop={6} paddingBot={24}
              />
            </div>
          </div>
        )}

        {/* RSI */}
        {view === "rsi" && (
          <div style={{ height: 200 }}>
            {/* Overbought/oversold reference lines */}
            <div className="relative" style={{ height: 200 }}>
              <Line data={rsiChartData} options={rsiOpts} />
              {/* Horizontal lines at 70 and 30 */}
              <div className="absolute inset-0 pointer-events-none"
                style={{ top: "10%", bottom: "15%" }}>
                <div className="absolute w-full border-t border-dashed border-red-500/25"
                  style={{ top: `${(1 - 70 / 100) * 100}%` }}>
                  <span className="absolute right-0 text-[8px] text-red-400/50 -top-3 pr-1">70</span>
                </div>
                <div className="absolute w-full border-t border-dashed border-emerald-500/25"
                  style={{ top: `${(1 - 30 / 100) * 100}%` }}>
                  <span className="absolute right-0 text-[8px] text-emerald-400/50 -top-3 pr-1">30</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MACD */}
        {view === "macd" && (
          <div style={{ height: 200 }}>
            <Line data={macdChartData} options={macdOpts} />
          </div>
        )}

        {/* Volume micro-chart */}
        <div style={{ height: 40 }} className="mt-1 opacity-50">
          <Bar
            data={{
              labels,
              datasets: [{
                label: "Volume",
                data: volumes,
                backgroundColor: slice.map((p, i) =>
                  (p.close ?? 0) >= (p.open ?? p.close ?? 0)
                    ? "rgba(16,185,129,0.35)"
                    : "rgba(239,68,68,0.35)"
                ),
                borderColor: "transparent",
              }],
            }}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              animation: false,
              plugins: { legend: { display: false }, tooltip: { enabled: false } },
              scales: {
                x: { display: false },
                y: { display: false },
              },
            }}
          />
        </div>

        {/* Indicator legend */}
        <div className="flex items-center gap-4 mt-2 px-1">
          {view === "candle" && (
            <>
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded-sm bg-emerald-500/60" />
                <span className="text-[9px] text-gray-600">Bullish candle</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded-sm bg-red-500/60" />
                <span className="text-[9px] text-gray-600">Bearish candle</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-4 h-px bg-indigo-400/50 border-t border-dashed border-indigo-400/60" />
                <span className="text-[9px] text-gray-600">Bollinger Bands (20,2)</span>
              </div>
            </>
          )}
          {view === "rsi" && (
            <>
              <div className="flex items-center gap-1">
                <div className="w-3 h-px bg-red-400/50 border-t border-dashed border-red-400" />
                <span className="text-[9px] text-gray-600">Overbought (70)</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-3 h-px bg-emerald-400/50 border-t border-dashed border-emerald-400" />
                <span className="text-[9px] text-gray-600">Oversold (30)</span>
              </div>
            </>
          )}
          {view === "macd" && (
            <>
              <div className="flex items-center gap-1">
                <div className="w-3 h-0.5 bg-blue-400 rounded" />
                <span className="text-[9px] text-gray-600">MACD line</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-3 h-0.5 bg-pink-400 rounded" />
                <span className="text-[9px] text-gray-600">Signal line</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-3 h-2 bg-emerald-500/40 rounded-sm" />
                <span className="text-[9px] text-gray-600">Histogram</span>
              </div>
            </>
          )}
          <span className="ml-auto text-[9px] text-gray-700 font-mono">
            {slice.length}h · {currency}
          </span>
        </div>
      </div>
    </div>
  );
}
