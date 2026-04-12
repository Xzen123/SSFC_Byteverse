import React, { useState, useCallback } from "react";
import SearchBar from "../components/SearchBar";
import StockChart from "../components/StockChart";
import PredictionCards from "../components/PredictionCards";
import PostsFeed from "../components/PostsFeed";
import RiskIndicator from "../components/RiskIndicator";
import TechnicalIndicators from "../components/TechnicalIndicators";
import SectorPredictions from "../components/SectorPredictions";
import GeoHeatmap from "../components/GeoHeatmap";
import WhatIfSimulator from "../components/WhatIfSimulator";
import AlertSystem from "../components/AlertSystem";
import ConfidenceFusionIndex from "../components/ConfidenceFusionIndex";
import MacroRegime from "../components/MacroRegime";
import BacktestingPanel from "../components/BacktestingPanel";
import BotDetectorPanel from "../components/BotDetectorPanel";
import CausalityReport from "../components/CausalityReport";
import { runPrediction, fetchStockData } from "../services/api";
import { getCurrency, getSymbol, isIndianStock } from "../utils/currency";
import { AlertCircle, Activity, BarChart2, Cpu, Brain, Link2, Bot, FlaskConical } from "lucide-react";

const PIPELINE_STEPS = [
  "Fetching live stock data",
  "Scraping GDELT + Google News",
  "Running NLP (FinBERT + Ultimatum)",
  "Granger Causality analysis",
  "Bot activity detection",
  "XGBoost prediction (18 features)",
  "Computing SHAP + CFI",
];

export default function Dashboard() {
  const [ticker, setTicker] = useState("");
  const [stockData, setStockData] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [phase, setPhase] = useState("idle");
  const [stepIdx, setStepIdx] = useState(0);

  const handleSearch = useCallback(async (searchTicker) => {
    if (!searchTicker.trim()) return;

    const t = searchTicker.trim().toUpperCase();
    setTicker(t);
    setLoading(true);
    setError(null);
    setPrediction(null);
    setStockData(null);
    setPhase("stock");
    setStepIdx(0);

    try {
      const stock = await fetchStockData(t, "5d", "1h");
      setStockData(stock);
      setPhase("predicting");

      // Simulate step progress during the longer prediction call
      let si = 1;
      const stepTimer = setInterval(() => {
        si = Math.min(si + 1, PIPELINE_STEPS.length - 2);
        setStepIdx(si);
      }, 1800);

      const pred = await runPrediction(t);
      clearInterval(stepTimer);
      setStepIdx(PIPELINE_STEPS.length - 1);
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
    <div className="space-y-6 animate-fade-in">
      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Prediction Dashboard</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            Real-time causal AI · Granger Causality · HFT Detection · XGBoost
          </p>
        </div>
        <div className="flex items-center gap-2 text-[10px] text-gray-500">
          <span className="badge badge-neutral text-[10px]">FinBERT</span>
          <span className="badge badge-neutral text-[10px]">Granger</span>
          <span className="badge badge-neutral text-[10px]">XGBoost</span>
          <span className="badge badge-neutral text-[10px]">SHAP</span>
        </div>
      </div>

      {/* ── Search Bar ────────────────────────────────────────────────────── */}
      <SearchBar onSearch={handleSearch} loading={loading} />

      {/* ── Loading State ─────────────────────────────────────────────────── */}
      {loading && (
        <div className="glass-card p-8 text-center animate-slide-up">
          <div className="spinner mx-auto mb-4" />
          <p className="text-gray-300 font-medium mb-6">
            {phase === "stock" && `Fetching live data for ${ticker}...`}
            {phase === "predicting" && `Running 9-layer SSFC pipeline for ${ticker}...`}
          </p>
          <div className="flex flex-col items-start gap-2 max-w-xs mx-auto">
            {PIPELINE_STEPS.map((step, i) => (
              <div key={i} className="flex items-center gap-2 text-xs">
                <div className={`w-2 h-2 rounded-full flex-shrink-0 transition-all ${
                  i < stepIdx ? "bg-emerald-400" :
                  i === stepIdx ? "bg-blue-400 animate-pulse" :
                  "bg-gray-700"
                }`} />
                <span className={i < stepIdx ? "text-emerald-400" : i === stepIdx ? "text-blue-300" : "text-gray-600"}>
                  {step}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Error State ───────────────────────────────────────────────────── */}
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

      {/* ── Welcome State ─────────────────────────────────────────────────── */}
      {!loading && !error && !stockData && (
        <div className="space-y-6">
          {/* Feature cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { icon: Brain, title: "Ultimatum Detector", desc: "Identifies If/Then threat language from Defense OEMs and World Leaders using FinBERT" },
              { icon: Link2, title: "Causal AI", desc: "Granger Causality mathematically proves a post triggered a specific stock move" },
              { icon: Activity, title: "Multi-Horizon TFT", desc: "Predicts 1h, 4h, and 24h impacts simultaneously with 18-feature XGBoost" },
              { icon: Bot, title: "Bot Detection", desc: "Identifies HFT front-running and Algorithm Front-Running before a market crash" },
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

          {/* Sector table + Geo heatmap (always visible) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectorPredictions />
            <GeoHeatmap geoData={[]} />
          </div>

          {/* What-If + Alert panels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <WhatIfSimulator ticker="" />
            <AlertSystem prediction={null} ticker="" />
          </div>
        </div>
      )}

      {/* ── Main Dashboard (after search) ─────────────────────────────────── */}
      {stockData && !loading && (() => {
        const currency   = getCurrency(stockData);
        const currSymbol = getSymbol(currency);
        const isIndia    = isIndianStock(stockData);
        return (
        <div className="space-y-6 animate-float-up">
          {/* Stock header */}
          <div className="glass-card-bright px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-extrabold font-mono text-white">{stockData.ticker}</span>
                {isIndia && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                    style={{ background: "rgba(255,153,0,0.15)", color: "#ffb347", border: "1px solid rgba(255,153,0,0.35)" }}>
                    {stockData.exchange === "NSE" || stockData.ticker?.endsWith(".NS") ? "🇮🇳 NSE" : "🇮🇳 BSE"}
                  </span>
                )}
                {prediction && <RiskIndicator risk={prediction.risk_level} />}
                {prediction?.ultimatum_detected && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 font-mono animate-pulse">
                    ⚠️ ULTIMATUM
                  </span>
                )}
                {prediction?.bot_detection?.spike_detected && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 font-mono">
                    ⚡ HFT ALERT
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-400 mt-0.5">{stockData.info?.name || stockData.ticker}</p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold font-mono text-white">
                {currSymbol}{stockData.current_price?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className={`text-sm font-medium ${stockData.change >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {stockData.change >= 0 ? "+" : ""}{currSymbol}{Math.abs(stockData.change)?.toFixed(2)}
                {" "}({stockData.change_pct >= 0 ? "+" : ""}{stockData.change_pct?.toFixed(2)}%)
              </div>
            </div>
          </div>

          {/* Stock Chart */}
          <StockChart priceHistory={stockData.price_history} ticker={stockData.ticker} currency={currency} />

          {/* Prediction cards */}
          {prediction && (
            <>
              <PredictionCards
                predictions={prediction.predictions}
                ticker={ticker}
                currentPrice={stockData?.current_price}
                currency={currency}
              />

              {/* Row 1: CFI + Alerts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ConfidenceFusionIndex cfi={prediction.confidence_fusion_index} />
                <AlertSystem prediction={prediction} ticker={ticker} />
              </div>

              {/* Row 2: Technical + Signal Intelligence */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <TechnicalIndicators indicators={prediction.technical_indicators} />
                <PostsFeed
                  ticker={ticker}
                  postsAnalyzed={prediction.posts_analyzed}
                  reasoning={prediction.reasoning}
                  anomalies={prediction.anomalies}
                  conflicts={prediction.conflicts}
                  attentionHighlights={prediction.attention_highlights || []}
                  initialPosts={prediction.scored_posts || []}
                />
              </div>

              {/* Row 3: Sector table + Geo heatmap */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SectorPredictions />
                <GeoHeatmap geoData={prediction.geo_heatmap || []} hasPrediction={!!prediction} />
              </div>

              {/* Row 4: What-If simulator (full width) */}
              <WhatIfSimulator ticker={ticker} />

              {/* Layer 5-8: Macro, Bot, Causality, Backtesting */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                 {prediction.macro_overlay ? <MacroRegime macroData={prediction.macro_overlay} /> : <div/>}
                 {prediction.historical_matches ? <BacktestingPanel matches={prediction.historical_matches} /> : <div/>}
                 {prediction.bot_detection ? <BotDetectorPanel botDetection={prediction.bot_detection} /> : <div/>}
                 {prediction.causality ? <CausalityReport causality={prediction.causality} /> : <div/>}
              </div>
            </>
          )}
        </div>
        );
      })()}
    </div>
  );
}
