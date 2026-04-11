import React, { useState, useCallback } from "react";
import SearchBar from "../components/SearchBar";
import StockChart from "../components/StockChart";
import PredictionCards from "../components/PredictionCards";
import PostsFeed from "../components/PostsFeed";
import RiskIndicator from "../components/RiskIndicator";
import TechnicalIndicators from "../components/TechnicalIndicators";
import { runPrediction, fetchStockData } from "../services/api";
import { AlertCircle, Activity, BarChart2, Cpu } from "lucide-react";

export default function Dashboard() {
  const [ticker, setTicker] = useState("");
  const [stockData, setStockData] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [phase, setPhase] = useState("idle"); // idle | stock | predicting | done

  const handleSearch = useCallback(async (searchTicker) => {
    if (!searchTicker.trim()) return;

    const t = searchTicker.trim().toUpperCase();
    setTicker(t);
    setLoading(true);
    setError(null);
    setPrediction(null);
    setStockData(null);
    setPhase("stock");

    try {
      // Fetch stock chart data first
      const stock = await fetchStockData(t, "5d", "1h");
      setStockData(stock);
      setPhase("predicting");

      // Run full prediction pipeline
      const pred = await runPrediction(t);
      setPrediction(pred);
      setPhase("done");
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
      setPhase("idle");
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <div className="space-y-8 animate-fade-in">
      {/* ── Hero Header ───────────────────────────────────────────────────── */}
      <div className="text-center pt-4 pb-2">
        <div className="inline-flex items-center gap-2 bg-primary-500/10 border border-primary-500/20 px-4 py-1.5 rounded-full text-xs text-primary-400 mb-4">
          <Cpu className="w-3 h-3" />
          AI-Powered • Authority-Verified • Free Sources
        </div>
        <h2 className="text-4xl sm:text-5xl font-extrabold gradient-text mb-3 leading-tight">
          Stock Movement Predictor
        </h2>
        <p className="text-gray-400 text-base max-w-2xl mx-auto">
          Predicts 1h, 4h, and 24h stock movements using only verified posts from CEOs,
          government officials, and regulatory bodies — combined with live technical analysis.
        </p>
      </div>

      {/* ── Search Bar ────────────────────────────────────────────────────── */}
      <SearchBar onSearch={handleSearch} loading={loading} />

      {/* ── Loading Phases ─────────────────────────────────────────────────── */}
      {loading && (
        <div className="glass-card p-8 text-center animate-slide-up">
          <div className="spinner mx-auto mb-4" />
          <p className="text-gray-300 font-medium">
            {phase === "stock" && `Fetching live data for ${ticker}...`}
            {phase === "predicting" && `Running AI prediction engine for ${ticker}...`}
          </p>
          <div className="flex items-center justify-center gap-6 mt-6">
            {[
              { label: "Fetching stock data", done: phase !== "stock" },
              { label: "Analyzing authority posts", done: phase === "done" },
              { label: "Computing predictions", done: phase === "done" },
            ].map((step, i) => (
              <div key={i} className="flex items-center gap-2 text-xs">
                <div className={`w-2 h-2 rounded-full ${
                  step.done ? "bg-emerald-400" :
                  (i === 0 && phase === "stock") || (i === 1 && phase === "predicting") || (i === 2 && phase === "predicting")
                    ? "bg-blue-400 animate-pulse" : "bg-gray-600"
                }`} />
                <span className={step.done ? "text-emerald-400" : "text-gray-400"}>{step.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Error State ────────────────────────────────────────────────────── */}
      {error && (
        <div className="glass-card p-6 border border-red-500/20 animate-slide-up">
          <div className="flex items-center gap-3 text-red-400">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <div>
              <p className="font-semibold">Failed to fetch data</p>
              <p className="text-sm text-red-400/70 mt-0.5">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Welcome State ──────────────────────────────────────────────────── */}
      {!loading && !error && !stockData && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { icon: Activity, title: "Live Technical Analysis", desc: "RSI, Moving Averages, Volume trends updated in real-time" },
            { icon: BarChart2, title: "Authority-Filtered Signals", desc: "Only CEO, regulator, and official account posts are analyzed" },
            { icon: Cpu, title: "3-Timeframe Predictions", desc: "Distinct 1h, 4h, and 24h predictions with confidence scores" },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="glass-card p-6 hover:border-primary-500/30 transition-all duration-300 group">
              <div className="w-10 h-10 rounded-xl bg-primary-500/10 group-hover:bg-primary-500/20 flex items-center justify-center mb-3 transition-all">
                <Icon className="w-5 h-5 text-primary-400" />
              </div>
              <h3 className="font-semibold text-white mb-1">{title}</h3>
              <p className="text-sm text-gray-400">{desc}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── Main Dashboard (after search) ─────────────────────────────────── */}
      {stockData && !loading && (
        <div className="space-y-6 animate-float-up">
          {/* Stock info header */}
          <div className="glass-card-bright px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-extrabold font-mono text-white">{stockData.ticker}</span>
                {prediction && <RiskIndicator risk={prediction.risk_level} />}
              </div>
              <p className="text-sm text-gray-400 mt-0.5">{stockData.info?.name || stockData.ticker}</p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold font-mono text-white">
                ${stockData.current_price?.toFixed(2)}
              </div>
              <div className={`text-sm font-medium ${stockData.change >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {stockData.change >= 0 ? "+" : ""}{stockData.change?.toFixed(2)}
                {" "}({stockData.change_pct >= 0 ? "+" : ""}{stockData.change_pct?.toFixed(2)}%)
              </div>
            </div>
          </div>

          {/* Stock Chart */}
          <StockChart priceHistory={stockData.price_history} ticker={stockData.ticker} />

          {/* Prediction cards */}
          {prediction && (
            <>
              <PredictionCards predictions={prediction.predictions} ticker={ticker} />

              {/* Two-column: technicals + posts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <TechnicalIndicators indicators={prediction.technical_indicators} />
                <PostsFeed
                  posts={prediction.posts_analyzed > 0 ? [] : []}
                  ticker={ticker}
                  postsAnalyzed={prediction.posts_analyzed}
                  reasoning={prediction.reasoning}
                  anomalies={prediction.anomalies}
                  conflicts={prediction.conflicts}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
