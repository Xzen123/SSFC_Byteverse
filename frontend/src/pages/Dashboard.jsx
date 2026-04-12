import React, { useState, useCallback } from "react";
import SearchBar          from "../components/SearchBar";
import StockChart         from "../components/StockChart";
import PredictionCards    from "../components/PredictionCards";
import PostsFeed          from "../components/PostsFeed";
import RiskIndicator      from "../components/RiskIndicator";
import TechnicalIndicators from "../components/TechnicalIndicators";
import SectorPredictions  from "../components/SectorPredictions";
import GeoHeatmap         from "../components/GeoHeatmap";
import WhatIfSimulator    from "../components/WhatIfSimulator";
import AlertSystem        from "../components/AlertSystem";
import ConfidenceFusionIndex from "../components/ConfidenceFusionIndex";
import MacroRegime        from "../components/MacroRegime";
import BacktestingPanel   from "../components/BacktestingPanel";
import BotDetectorPanel   from "../components/BotDetectorPanel";
import CausalityReport    from "../components/CausalityReport";
import { runPrediction, fetchStockData } from "../services/api";
import { getCurrency, getSymbol, isIndianStock } from "../utils/currency";
import {
  AlertCircle, Activity, BarChart2, Cpu, Brain, Link2,
  Bot, FlaskConical, Globe2, Shield, Layers, TrendingUp,
} from "lucide-react";

/* ── Pipeline steps ─────────────────────────────────────────── */
const PIPELINE_STEPS = [
  "Fetching live stock data",
  "Scraping GDELT + Google News",
  "Running NLP (FinBERT + Ultimatum)",
  "Granger Causality analysis",
  "Bot activity detection",
  "XGBoost prediction (18 features)",
  "Computing SHAP + CFI",
];

/* ── Tab icon wrapper ───────────────────────────────────────── */
function LayoutIcon(props) {
  return <Layers {...props} />;
}

/* ── Tab definitions ───────────────────────────────────────── */
const TABS = [
  { id: "overview",      icon: LayoutIcon,  label: "Overview" },
  { id: "prediction",    icon: TrendingUp,  label: "Prediction" },
  { id: "intelligence",  icon: Brain,       label: "Intelligence" },
  { id: "geopolitical",  icon: Globe2,      label: "Geopolitical" },
  { id: "advanced",      icon: FlaskConical, label: "Advanced" },
];


/* ── Empty placeholder ────────────────────────────────────── */
function EmptyPrompt({ tab }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">
        <tab.icon className="w-6 h-6" style={{ color: "var(--text-muted)" }} />
      </div>
      <p className="text-sm font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>
        Search a stock ticker to load {tab.label} data
      </p>
      <p className="text-xs" style={{ color: "var(--text-muted)" }}>Try TSLA, AAPL, RELIANCE.NS, or TCS.NS</p>
    </div>
  );
}

/* ── Stock header bar ────────────────────────────────────────── */
function StockHeader({ stockData, prediction, currency, currSymbol, isIndia, ticker }) {
  if (!stockData) return null;
  return (
    <div className="glass-card-bright px-6 py-4 flex flex-wrap items-center justify-between gap-4 mb-6">
      <div>
        <div className="flex items-center gap-3">
          <span className="text-2xl font-extrabold font-mono text-white">{stockData.ticker}</span>
          {isIndia && (
            <span
              className="text-[10px] px-2 py-0.5 rounded-full font-bold"
              style={{ background: "rgba(255,153,0,0.15)", color: "#ffb347", border: "1px solid rgba(255,153,0,0.35)" }}
            >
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
  );
}

/* ══════════════════════════════════════════════════════════════
   TAB CONTENT PANELS
════════════════════════════════════════════════════════════════ */

/* --- Overview Tab --- */
function OverviewTab({ stockData, prediction }) {
  const FEATURE_CARDS = [
    { icon: Brain,    title: "Ultimatum Detector",  desc: "Identifies If/Then threat language from Defense OEMs and World Leaders using FinBERT" },
    { icon: Link2,    title: "Causal AI",           desc: "Granger Causality mathematically proves a post triggered a specific stock move" },
    { icon: Activity, title: "Multi-Horizon TFT",   desc: "Predicts 1h, 4h, and 24h impacts simultaneously with 18-feature XGBoost" },
    { icon: Bot,      title: "Bot Detection",       desc: "Identifies HFT front-running and Algorithm Front-Running before a market crash" },
  ];

  return (
    <div className="section-gap animate-fade-in">
      {/* Feature cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {FEATURE_CARDS.map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="card p-6 hover-lift group cursor-default"
            style={{ border: "1px solid rgba(29,78,216,0.12)" }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 transition-all"
              style={{ background: "rgba(29,78,216,0.10)" }}
            >
              <Icon className="w-5 h-5" style={{ color: "#60a5fa" }} />
            </div>
            <h3 className="font-semibold mb-2" style={{ color: "var(--text-primary)" }}>{title}</h3>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>{desc}</p>
          </div>
        ))}
      </div>

      {/* Sector table + Geo heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectorPredictions />
        <GeoHeatmap geoData={prediction?.geo_heatmap || []} hasPrediction={!!prediction} />
      </div>

      {/* What-If + Alert */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <WhatIfSimulator ticker={stockData?.ticker || ""} />
        <AlertSystem prediction={prediction || null} ticker={stockData?.ticker || ""} />
      </div>
    </div>
  );
}

/* --- Prediction Tab --- */
function PredictionTab({ stockData, prediction, ticker, currency, currSymbol }) {
  if (!stockData) return <EmptyPrompt tab={TABS[1]} />;
  return (
    <div className="space-y-6 animate-fade-in">
      <StockChart priceHistory={stockData.price_history} ticker={stockData.ticker} currency={currency} />
      {prediction ? (
        <PredictionCards
          predictions={prediction.predictions}
          ticker={ticker}
          currentPrice={stockData?.current_price}
          currency={currency}
        />
      ) : (
        <div className="glass-card p-8 text-center text-gray-500 text-sm">
          Prediction results will appear here after the pipeline completes.
        </div>
      )}
    </div>
  );
}

/* --- Intelligence Tab --- */
function IntelligenceTab({ stockData, prediction, ticker }) {
  if (!stockData || !prediction) return <EmptyPrompt tab={TABS[2]} />;
  return (
    <div className="space-y-6 animate-fade-in">
      {/* CFI + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ConfidenceFusionIndex cfi={prediction.confidence_fusion_index} />
        <AlertSystem prediction={prediction} ticker={ticker} />
      </div>

      {/* Technical + Signal intelligence */}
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
    </div>
  );
}

/* --- Geopolitical Tab --- */
function GeopoliticalTab({ stockData, prediction, ticker }) {
  if (!stockData || !prediction) return <EmptyPrompt tab={TABS[3]} />;
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Full-width geo heatmap */}
      <GeoHeatmap geoData={prediction.geo_heatmap || []} hasPrediction={!!prediction} />

      {/* Macro + Causality */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {prediction.macro_overlay
          ? <MacroRegime macroData={prediction.macro_overlay} />
          : <div className="glass-card p-6 flex items-center justify-center text-gray-600 text-sm">Macro data unavailable</div>}
        {prediction.causality
          ? <CausalityReport causality={prediction.causality} />
          : <div className="glass-card p-6 flex items-center justify-center text-gray-600 text-sm">Causality data unavailable</div>}
      </div>
    </div>
  );
}

/* --- Advanced Tab --- */
function AdvancedTab({ stockData, prediction, ticker }) {
  if (!stockData) return <EmptyPrompt tab={TABS[4]} />;
  return (
    <div className="space-y-6 animate-fade-in">
      {/* What-If full width */}
      <WhatIfSimulator ticker={ticker} />

      {/* Bot + Backtesting */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {prediction?.bot_detection
          ? <BotDetectorPanel botDetection={prediction.bot_detection} />
          : <div className="glass-card p-6 flex items-center justify-center text-gray-600 text-sm">Bot detection data unavailable</div>}
        {prediction?.historical_matches
          ? <BacktestingPanel matches={prediction.historical_matches} />
          : <div className="glass-card p-6 flex items-center justify-center text-gray-600 text-sm">Backtesting data unavailable</div>}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   MAIN DASHBOARD
════════════════════════════════════════════════════════════════ */
export default function Dashboard() {
  const [ticker,    setTicker]    = useState("");
  const [stockData, setStockData] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState(null);
  const [phase,     setPhase]     = useState("idle");
  const [stepIdx,   setStepIdx]   = useState(0);
  const [activeTab, setActiveTab] = useState("overview");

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
    setActiveTab("overview");

    try {
      const stock = await fetchStockData(t, "5d", "1h");
      setStockData(stock);
      setPhase("predicting");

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
      setActiveTab("prediction"); // Auto-switch to prediction tab
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
      setPhase("idle");
    } finally {
      setLoading(false);
    }
  }, []);

  const currency   = stockData ? getCurrency(stockData)   : "USD";
  const currSymbol = stockData ? getSymbol(currency)      : "$";
  const isIndia    = stockData ? isIndianStock(stockData) : false;

  const currentTab = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <div className="section-gap animate-fade-in">
      {/* ── Page header ─────────────────────────── */}
      <div className="page-header flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1>Prediction Dashboard</h1>
          <p>Real-time causal AI · Granger Causality · HFT Detection · XGBoost</p>
        </div>
        <div className="flex items-center gap-2">
          {["FinBERT", "Granger", "XGBoost", "SHAP"].map(tag => (
            <span key={tag} className="badge badge-neutral text-[10px]">{tag}</span>
          ))}
        </div>
      </div>

      {/* ── Search Bar ── always visible ──────────────────── */}
      <SearchBar onSearch={handleSearch} loading={loading} />

      {/* ── Loading State ─────────────────────────────────── */}
      {loading && (
        <div className="glass-card p-8 text-center animate-slide-up">
          <div className="spinner mx-auto mb-4" />
          <p className="text-gray-300 font-medium mb-6">
            {phase === "stock"      && `Fetching live data for ${ticker}...`}
            {phase === "predicting" && `Running 9-layer SSFC pipeline for ${ticker}...`}
          </p>
          <div className="flex flex-col items-start gap-2 max-w-xs mx-auto">
            {PIPELINE_STEPS.map((step, i) => (
              <div key={i} className="flex items-center gap-2 text-xs">
                <div className={`w-2 h-2 rounded-full flex-shrink-0 transition-all ${
                  i < stepIdx  ? "bg-emerald-400" :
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

      {/* ── Error State ─────────────────────────── */}
      {error && (
        <div className="error-banner animate-slide-up">
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
          <div>
            <p className="font-semibold text-red-400">Failed to fetch data</p>
            <p className="text-sm text-red-400/70 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* ── Main content (after loading) ──────────────────── */}
      {!loading && (
        <>
          {/* Stock header — shown when stock is loaded */}
          {stockData && (
            <StockHeader
              stockData={stockData}
              prediction={prediction}
              currency={currency}
              currSymbol={currSymbol}
              isIndia={isIndia}
              ticker={ticker}
            />
          )}

          {/* ── Tab Bar ─────────────────────────────────── */}
          <div className="tab-bar" role="tablist">
            {TABS.map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                id={`tab-${id}`}
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={`tab-btn ${activeTab === id ? "active" : ""}`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* ── Tab Panels ──────────────────────────────── */}
          <div className="tab-panel" role="tabpanel">
            {activeTab === "overview" && (
              <OverviewTab
                stockData={stockData}
                prediction={prediction}
              />
            )}
            {activeTab === "prediction" && (
              <PredictionTab
                stockData={stockData}
                prediction={prediction}
                ticker={ticker}
                currency={currency}
                currSymbol={currSymbol}
              />
            )}
            {activeTab === "intelligence" && (
              <IntelligenceTab
                stockData={stockData}
                prediction={prediction}
                ticker={ticker}
              />
            )}
            {activeTab === "geopolitical" && (
              <GeopoliticalTab
                stockData={stockData}
                prediction={prediction}
                ticker={ticker}
              />
            )}
            {activeTab === "advanced" && (
              <AdvancedTab
                stockData={stockData}
                prediction={prediction}
                ticker={ticker}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
