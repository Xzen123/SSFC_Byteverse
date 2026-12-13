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
import { Card, CardHeader, CardBody } from "./ui/Card";
import { EmptyState } from "./ui/StatusState";
import { BarChart2 } from "lucide-react";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

function computeRSI(closes, period = 14) {
  const rsi = new Array(closes.length).fill(null);
  if (closes.length < period + 1) return rsi;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gains += d;
    else losses -= d;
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
  const first = data.slice(0, period).filter((v) => v !== null);
  if (first.length < period) return ema;
  ema[period - 1] = first.reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < data.length; i++) {
    if (data[i] === null) {
      ema[i] = ema[i - 1];
      continue;
    }
    ema[i] = data[i] * k + ema[i - 1] * (1 - k);
  }
  return ema;
}

function computeMACD(closes) {
  const ema12 = computeEMA(closes, 12);
  const ema26 = computeEMA(closes, 26);
  const macd = closes.map((_, i) =>
    ema12[i] !== null && ema26[i] !== null ? ema12[i] - ema26[i] : null
  );
  const signal = computeEMA(
    macd.map((v) => v ?? 0),
    9
  );
  const histogram = macd.map((m, i) => (m !== null && signal[i] !== null ? m - signal[i] : null));
  return { macd, signal, histogram };
}

function computeBB(closes, period = 20) {
  return closes.map((_, i) => {
    if (i < period - 1) return { upper: null, lower: null, mid: null };
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / period;
    const std = Math.sqrt(slice.reduce((a, b) => a + (b - mean) ** 2, 0) / period);
    return { upper: mean + 2 * std, lower: mean - 2 * std, mid: mean };
  });
}

export default function StockChart({ priceHistory = [], ticker = "", currency = "USD" }) {
  const [view, setView] = useState("price");
  const [range, setRange] = useState(48);
  const sym = getSymbol(currency);

  const data = useMemo(() => {
    if (!priceHistory.length) return null;
    const slice = priceHistory.slice(-range);
    const labels = slice.map((p) => {
      const d = new Date(p.timestamp);
      return d.toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    });
    const closes = slice.map((p) => p.close);
    const highs = slice.map((p) => p.high ?? p.close);
    const lows = slice.map((p) => p.low ?? p.close);
    const volumes = slice.map((p) => p.volume ?? 0);
    const first = closes[0];
    const last = closes[closes.length - 1];
    const isUp = last >= first;
    const changePct = (((last - first) / (first || 1)) * 100).toFixed(2);
    const rsi = computeRSI(closes);
    const bb = computeBB(closes);
    const { macd, signal, histogram } = computeMACD(closes);

    return { slice, labels, closes, highs, lows, volumes, isUp, changePct, rsi, bb, macd, signal, histogram };
  }, [priceHistory, range]);

  if (!data) {
    return <EmptyState icon={BarChart2} title="No price history available" />;
  }

  const { slice, labels, closes, highs, lows, volumes, isUp, changePct, rsi, bb, macd, signal, histogram } = data;

  const baseOpts = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 150 },
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#18181b",
        borderColor: "#3f3f46",
        borderWidth: 1,
        titleColor: "#a1a1aa",
        bodyColor: "#fafafa",
        padding: 10,
      },
    },
    scales: {
      x: {
        grid: { color: "rgba(255,255,255,0.04)", drawBorder: false },
        ticks: { color: "#71717a", maxTicksLimit: 7, maxRotation: 0, font: { size: 11 } },
      },
      y: {
        position: "right",
        grid: { color: "rgba(255,255,255,0.05)", drawBorder: false },
        ticks: { color: "#a1a1aa", font: { size: 11 } },
      },
    },
  };

  const priceChartData = {
    labels,
    datasets: [
      {
        label: "Close",
        data: closes,
        borderColor: isUp ? "#10b981" : "#ef4444",
        backgroundColor: isUp ? "rgba(16,185,129,0.08)" : "rgba(239,68,68,0.08)",
        borderWidth: 2,
        fill: true,
        tension: 0.2,
        pointRadius: 0,
        pointHoverRadius: 4,
      },
      {
        label: "High",
        data: highs,
        borderColor: "rgba(161,161,170,0.22)",
        borderWidth: 1,
        borderDash: [2, 2],
        fill: false,
        pointRadius: 0,
      },
      {
        label: "Low",
        data: lows,
        borderColor: "rgba(161,161,170,0.22)",
        borderWidth: 1,
        borderDash: [2, 2],
        fill: false,
        pointRadius: 0,
      },
      {
        label: "BB Upper",
        data: bb.map((b) => b.upper),
        borderColor: "rgba(59,130,246,0.45)",
        borderWidth: 1,
        borderDash: [4, 4],
        fill: false,
        pointRadius: 0,
      },
      {
        label: "BB Lower",
        data: bb.map((b) => b.lower),
        borderColor: "rgba(59,130,246,0.45)",
        borderWidth: 1,
        borderDash: [4, 4],
        fill: false,
        pointRadius: 0,
      },
    ],
  };

  const priceOpts = {
    ...baseOpts,
    plugins: {
      ...baseOpts.plugins,
      tooltip: {
        ...baseOpts.plugins.tooltip,
        callbacks: {
          label: (ctx) => {
            if (ctx.parsed?.y == null) return null;
            return ` ${ctx.dataset.label}: ${sym}${ctx.parsed.y.toLocaleString("en-IN", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`;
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

  const rsiChartData = {
    labels,
    datasets: [
      {
        label: "RSI (14)",
        data: rsi,
        borderColor: "#60a5fa",
        borderWidth: 1.75,
        fill: false,
        pointRadius: 0,
        spanGaps: true,
      },
    ],
  };

  const rsiOpts = {
    ...baseOpts,
    scales: {
      ...baseOpts.scales,
      y: {
        ...baseOpts.scales.y,
        min: 0,
        max: 100,
        ticks: { ...baseOpts.scales.y.ticks, stepSize: 25 },
      },
    },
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
        spanGaps: true,
      },
      {
        label: "Signal",
        data: signal,
        borderColor: "#f59e0b",
        borderWidth: 1.5,
        fill: false,
        pointRadius: 0,
        spanGaps: true,
      },
      {
        label: "Histogram",
        data: histogram,
        type: "bar",
        backgroundColor: histogram.map((h) =>
          h === null ? "transparent" : h >= 0 ? "rgba(16,185,129,0.5)" : "rgba(239,68,68,0.5)"
        ),
        borderColor: "transparent",
      },
    ],
  };

  const lastClose = closes[closes.length - 1];

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={`${ticker} Price Action`}
        subtitle={`${sym}${lastClose?.toLocaleString("en-IN", { minimumFractionDigits: 2 })} · ${
          isUp ? "+" : ""
        }${changePct}% over ${slice.length}h`}
        icon={BarChart2}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 border border-neutral-800 rounded-lg p-0.5 bg-neutral-950">
              {[
                { id: "price", label: "Price + BB" },
                { id: "rsi", label: "RSI(14)" },
                { id: "macd", label: "MACD" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setView(t.id)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                    view === t.id ? "bg-neutral-800 text-neutral-100" : "text-neutral-400 hover:text-neutral-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              {[24, 48, 72, 120].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2 py-1 text-xs font-mono rounded-md transition-colors ${
                    range === r
                      ? "bg-neutral-800 text-neutral-100 border border-neutral-700"
                      : "text-neutral-400 hover:text-neutral-200"
                  }`}
                >
                  {r}h
                </button>
              ))}
            </div>
          </div>
        }
      />

      <CardBody className="space-y-3">
        <div className="h-64">
          {view === "price" && <Line data={priceChartData} options={priceOpts} />}
          {view === "rsi" && <Line data={rsiChartData} options={rsiOpts} />}
          {view === "macd" && <Line data={macdChartData} options={baseOpts} />}
        </div>

        <div className="h-10 opacity-70">
          <Bar
            data={{
              labels,
              datasets: [
                {
                  label: "Volume",
                  data: volumes,
                  backgroundColor: slice.map((p) =>
                    (p.close ?? 0) >= (p.open ?? p.close ?? 0)
                      ? "rgba(16,185,129,0.4)"
                      : "rgba(239,68,68,0.4)"
                  ),
                },
              ],
            }}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              animation: false,
              plugins: { legend: { display: false }, tooltip: { enabled: false } },
              scales: { x: { display: false }, y: { display: false } },
            }}
          />
        </div>
      </CardBody>
    </Card>
  );
}
