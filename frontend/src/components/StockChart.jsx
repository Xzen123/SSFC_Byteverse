import React, { useMemo } from "react";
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
import { Line } from "react-chartjs-2";
import { BarChart2 } from "lucide-react";

ChartJS.register(
  CategoryScale, LinearScale, PointElement, LineElement,
  BarElement, Title, Tooltip, Legend, Filler
);

export default function StockChart({ priceHistory = [], ticker = "" }) {
  const chartData = useMemo(() => {
    if (!priceHistory.length) return null;

    // Show last 48 data points for readability
    const slice = priceHistory.slice(-48);
    const labels = slice.map((p) => {
      const d = new Date(p.timestamp);
      return d.toLocaleTimeString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    });

    const closes = slice.map((p) => p.close);
    const first = closes[0];
    const last = closes[closes.length - 1];
    const isUp = last >= first;

    const upColor = "rgba(16, 185, 129, 1)";
    const downColor = "rgba(239, 68, 68, 1)";
    const upFill = "rgba(16, 185, 129, 0.08)";
    const downFill = "rgba(239, 68, 68, 0.08)";
    const lineColor = isUp ? upColor : downColor;
    const fillColor = isUp ? upFill : downFill;

    return {
      labels,
      isUp,
      datasets: [
        {
          label: `${ticker} Price`,
          data: closes,
          borderColor: lineColor,
          backgroundColor: fillColor,
          borderWidth: 2,
          fill: true,
          tension: 0.3,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: lineColor,
        },
      ],
    };
  }, [priceHistory, ticker]);

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "rgba(10, 15, 30, 0.95)",
        borderColor: "rgba(59, 130, 246, 0.3)",
        borderWidth: 1,
        titleColor: "#9ca3af",
        bodyColor: "#ffffff",
        padding: 12,
        callbacks: {
          label: (ctx) => ` $${ctx.parsed.y.toFixed(2)}`,
        },
      },
    },
    scales: {
      x: {
        grid: { color: "rgba(255,255,255,0.03)", drawBorder: false },
        ticks: {
          color: "#4b5563",
          maxTicksLimit: 8,
          font: { size: 10, family: "JetBrains Mono" },
        },
      },
      y: {
        position: "right",
        grid: { color: "rgba(255,255,255,0.04)", drawBorder: false },
        ticks: {
          color: "#6b7280",
          font: { size: 11, family: "JetBrains Mono" },
          callback: (v) => `$${v.toFixed(0)}`,
        },
      },
    },
  };

  if (!chartData) {
    return (
      <div className="glass-card p-6 flex items-center justify-center h-64">
        <p className="text-gray-500 text-sm">No price data available</p>
      </div>
    );
  }

  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2 mb-4">
        <BarChart2 className="w-4 h-4 text-primary-400" />
        <h3 className="text-sm font-semibold text-gray-300">
          Price Chart — {ticker}
        </h3>
        <span className={`ml-auto text-xs font-mono px-2 py-0.5 rounded-md ${
          chartData.isUp ? "text-emerald-400 bg-emerald-400/10" : "text-red-400 bg-red-400/10"
        }`}>
          {chartData.isUp ? "▲ Trending Up" : "▼ Trending Down"}
        </span>
      </div>
      <div style={{ height: "280px" }}>
        <Line data={chartData} options={options} />
      </div>
    </div>
  );
}
