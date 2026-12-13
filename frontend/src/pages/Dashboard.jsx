import React, { useState, useCallback, useRef, useEffect, Suspense, lazy } from "react";
import {
  Layers, TrendingUp, Brain, Globe2, FlaskConical,
} from "lucide-react";
import SearchBar from "../components/SearchBar";
const StockChart = lazy(() => import("../components/StockChart"));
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
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Tabs } from "../components/ui/Tabs";
import { LoadingState, EmptyState, ErrorBanner } from "../components/ui/StatusState";
import { runPrediction, fetchStockData } from "../services/api";
import { getCurrency, getSymbol, isIndianStock } from "../utils/currency";
import { useAuth } from "../context/AuthContext";

const PIPELINE_STEPS = [
  "Fetching live market data",
  "Collecting news and social posts",
  "Running NLP sentiment and ultimatum analysis",
  "Evaluating Granger causality",
  "Detecting HFT bot activity",
  "Running v7 ensemble (36 features)",
  "Computing SHAP and Confidence Fusion Index",
];

const TABS = [
  { id: "overview",     icon: Layers,       label: "Overview" },
  { id: "prediction",   icon: TrendingUp,   label: "Prediction" },
  { id: "intelligence", icon: Brain,        label: "Intelligence" },
  { id: "geopolitical", icon: Globe2,       label: "Geopolitical" },
  { id: "advanced",     icon: FlaskConical, label: "Advanced" },
];

function StockHeader({ stockData, prediction, currSymbol, isIndia }) {
  if (!stockData) return null;
  const isUp = (stockData.change ?? 0) >= 0;
  const exchangeLabel =
    stockData.exchange === "NSE" || stockData.ticker?.endsWith(".NS") ? "NSE" : "BSE";

  return (
    <Card className="px-6 py-4 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xl font-bold font-mono text-neutral-100">{stockData.ticker}</span>
          {isIndia && <Badge tone="warning">{exchangeLabel}</Badge>}
          {prediction && <RiskIndicator risk={prediction.risk_level} />}
          {prediction?.ultimatum_detected && <Badge tone="negative">Ultimatum Signal</Badge>}
          {prediction?.bot_detection?.spike_detected && <Badge tone="warning">HFT Alert</Badge>}
        </div>
        <p className="text-sm text-neutral-400">{stockData.info?.name || stockData.ticker}</p>
      </div>

      <div className="text-right">
        <div className="text-2xl font-bold font-mono text-neutral-100 tabular-nums">
          {currSymbol}
          {stockData.current_price?.toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }) ?? "—"}
        </div>
        <div className={`text-sm font-mono ${isUp ? "text-emerald-400" : "text-red-400"}`}>
          {isUp ? "+" : "-"}
          {currSymbol}
          {Math.abs(stockData.change ?? 0).toFixed(2)} ({isUp ? "+" : ""}
          {(stockData.change_pct ?? 0).toFixed(2)}%)
        </div>
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const { preferences } = useAuth();
  const [ticker, setTicker] = useState("");
  const [stockData, setStockData] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [phase, setPhase] = useState("idle");
  const [stepIdx, setStepIdx] = useState(0);
  const [activeTab, setActiveTab] = useState("overview");
  const stepTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (stepTimerRef.current) clearInterval(stepTimerRef.current);
    };
  }, []);

  const handleSearch = useCallback(async (searchSym) => {
    const clean = (searchSym || "").trim().toUpperCase();
    if (!clean) return;

    if (stepTimerRef.current) {
      clearInterval(stepTimerRef.current);
      stepTimerRef.current = null;
    }

    setTicker(clean);
    setLoading(true);
    setError(null);
    setPrediction(null);
    setStockData(null);
    setPhase("stock");
    setStepIdx(0);

    try {
      const stock = await fetchStockData(clean, "5d", "1h");
      setStockData(stock);
      setPhase("predicting");

      let idx = 1;
      stepTimerRef.current = setInterval(() => {
        idx = Math.min(idx + 1, PIPELINE_STEPS.length - 2);
        setStepIdx(idx);
      }, 1800);

      const pred = await runPrediction(clean);
      setStepIdx(PIPELINE_STEPS.length - 1);
      setPrediction(pred);
      setPhase("done");
      setActiveTab("prediction");
    } catch (err) {
      setError(err.message || "Prediction request failed. Please try again.");
      setPhase("idle");
    } finally {
      if (stepTimerRef.current) {
        clearInterval(stepTimerRef.current);
        stepTimerRef.current = null;
      }
      setLoading(false);
    }
  }, []);

  const currency = stockData ? getCurrency(stockData) : "USD";
  const currSymbol = stockData ? getSymbol(currency) : "$";
  const isIndia = stockData ? isIndianStock(stockData) : false;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-100 tracking-tight">Prediction Dashboard</h1>
        <p className="text-sm text-neutral-400 mt-1">
          Search a ticker to run the 9-layer causal sentiment, Granger, and v7 ML pipeline.
        </p>
      </div>

      <SearchBar onSearch={handleSearch} loading={loading} />

      {loading && (
        <LoadingState
          message={
            phase === "stock"
              ? `Fetching market data for ${ticker}...`
              : `Running SSFC pipeline for ${ticker}...`
          }
        >
          <div className="mt-6 max-w-sm mx-auto text-left space-y-2">
            {PIPELINE_STEPS.map((step, i) => (
              <div key={step} className="flex items-center gap-2.5 text-xs">
                <span
                  className={`w-2 h-2 rounded-full flex-shrink-0 ${
                    i < stepIdx ? "bg-emerald-500" : i === stepIdx ? "bg-blue-500" : "bg-neutral-700"
                  }`}
                />
                <span
                  className={
                    i < stepIdx
                      ? "text-emerald-400"
                      : i === stepIdx
                      ? "text-neutral-100 font-medium"
                      : "text-neutral-500"
                  }
                >
                  {step}
                </span>
              </div>
            ))}
          </div>
        </LoadingState>
      )}

      {error && (
        <ErrorBanner
          title="Pipeline error"
          message={error}
          onRetry={ticker ? () => handleSearch(ticker) : undefined}
        />
      )}

      {!loading && (
        <>
          {stockData && (
            <StockHeader
              stockData={stockData}
              prediction={prediction}
              currSymbol={currSymbol}
              isIndia={isIndia}
            />
          )}

          <Tabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} label="Dashboard sections" />

          {activeTab === "overview" && (
            <div role="tabpanel" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <SectorPredictions />
              <WhatIfSimulator ticker={stockData?.ticker || ""} />
            </div>
          )}

          {activeTab === "prediction" && (
            <div role="tabpanel" className="space-y-6">
              {!stockData ? (
                <EmptyState
                  icon={TrendingUp}
                  title="No ticker selected"
                  description="Search for a stock symbol above (for example AAPL, TSLA, or RELIANCE.NS) to view price charts and 1h / 4h / 24h forecasts."
                />
              ) : (
                <>
                  <Suspense fallback={<LoadingState message="Loading chart..." />}>
                    <StockChart
                      priceHistory={stockData.price_history}
                      ticker={stockData.ticker}
                      currency={currency}
                    />
                  </Suspense>
                  {prediction ? (
                    <PredictionCards
                      predictions={prediction.predictions}
                      ticker={ticker}
                      currentPrice={stockData.current_price}
                      currency={currency}
                    />
                  ) : (
                    <EmptyState
                      icon={TrendingUp}
                      title="Prediction unavailable"
                      description="Price data loaded, but prediction output is not available yet."
                    />
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === "intelligence" && (
            <div role="tabpanel" className="space-y-6">
              {!stockData || !prediction ? (
                <EmptyState
                  icon={Brain}
                  title="Intelligence signals not loaded"
                  description="Run a prediction from the search bar to inspect Confidence Fusion Index, alerts, technicals, and scored posts."
                />
              ) : (
                <>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {preferences?.showConfidence !== false && (
                      <ConfidenceFusionIndex cfi={prediction.confidence_fusion_index} />
                    )}
                    <AlertSystem prediction={prediction} ticker={ticker} />
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <TechnicalIndicators indicators={prediction.technical_indicators} currency={currency} />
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
                </>
              )}
            </div>
          )}

          {activeTab === "geopolitical" && (
            <div role="tabpanel" className="space-y-6">
              {!stockData || !prediction ? (
                <EmptyState
                  icon={Globe2}
                  title="Geopolitical analysis not loaded"
                  description="Run a prediction from the search bar to inspect country risk exposure, macro regime, and Granger causality."
                />
              ) : (
                <>
                  <GeoHeatmap geoData={prediction.geo_heatmap || []} hasPrediction={Boolean(prediction)} />
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {prediction.macro_overlay ? (
                      <MacroRegime macroData={prediction.macro_overlay} />
                    ) : (
                      <EmptyState title="Macro data unavailable" />
                    )}
                    {prediction.causality ? (
                      <CausalityReport causality={prediction.causality} />
                    ) : (
                      <EmptyState title="Causality data unavailable" />
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === "advanced" && (
            <div role="tabpanel" className="space-y-6">
              {!stockData || !prediction ? (
                <EmptyState
                  icon={FlaskConical}
                  title="Advanced diagnostics not loaded"
                  description="Run a prediction from the search bar to inspect HFT bot detection and historical setup matches."
                />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {prediction.bot_detection ? (
                    <BotDetectorPanel botDetection={prediction.bot_detection} />
                  ) : (
                    <EmptyState title="Bot detection data unavailable" />
                  )}
                  {prediction.historical_matches ? (
                    <BacktestingPanel matches={prediction.historical_matches} />
                  ) : (
                    <EmptyState title="Backtesting data unavailable" />
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
