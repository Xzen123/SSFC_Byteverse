import React from "react";
import { Card, CardHeader, CardBody } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";

const LAYERS = [
  {
    num: "L1",
    label: "Data Ingestion",
    desc: "Concurrent ingestion from GDELT, Google News RSS, StockTwits, Reddit, Yahoo Finance news, and alternative news sources with title deduplication.",
    techs: ["GDELT", "Google News RSS", "StockTwits", "Reddit", "yfinance"],
  },
  {
    num: "L2",
    label: "NLP & Signal Extraction",
    desc: "FinBERT sentiment with VADER, TextBlob, and financial lexicon fallbacks, plus If/Then ultimatum detection and country/sector entity extraction.",
    techs: ["FinBERT", "VADER", "Lexicon", "Ultimatum Detector", "Entity NER"],
  },
  {
    num: "L3",
    label: "Trust & Credibility",
    desc: "Authority matching for CEOs, regulators, and official accounts paired with Bayesian source correlation tracking (TrustTracker).",
    techs: ["Authority DB", "TrustTracker", "Credibility Score"],
  },
  {
    num: "L4",
    label: "Granger Causality",
    desc: "Toda-Yamamoto and Granger F-tests on aligned sentiment and price-return series with transfer entropy and bootstrap confidence intervals.",
    techs: ["statsmodels", "Toda-Yamamoto", "Transfer Entropy"],
  },
  {
    num: "L5",
    label: "v7 ML Ensemble",
    desc: "36-feature XGBoost + RandomForest + LightGBM ensemble with Isotonic calibration and ATR-dynamic thresholds across 1h, 4h, and 24h horizons.",
    techs: ["XGBoost", "LightGBM", "RandomForest", "36 Features"],
  },
  {
    num: "L6",
    label: "HFT Bot Detection",
    desc: "Flags abnormal volume z-scores, coordinated posting bursts, and order-flow toxicity proxies ahead of price moves.",
    techs: ["Volume Z-score", "Burst Clustering", "VPIN Proxy"],
  },
  {
    num: "L7",
    label: "SHAP Explainability",
    desc: "TreeExplainer feature attribution decomposing each prediction horizon into ranked directional drivers.",
    techs: ["SHAP", "TreeExplainer", "Temporal Attribution"],
  },
  {
    num: "L8–L9",
    label: "Confidence Fusion & Live Feeds",
    desc: "Seven-signal weighted Confidence Fusion Index, HMM market regime detection, macro overlays, sector projections, and WebSocket streaming.",
    techs: ["CFI", "HMM Regime", "Macro Overlay", "WebSocket"],
  },
];

const DATA_SOURCES = [
  { name: "GDELT", type: "News events", key: "None", limit: "Rate-limited", status: "Active" },
  { name: "Google News", type: "RSS feed", key: "None", limit: "Unrestricted", status: "Active" },
  { name: "StockTwits", type: "Social feed", key: "None", limit: "200/hr", status: "Active" },
  { name: "Reddit", type: "Forum posts", key: "Optional", limit: "60/min", status: "Active" },
  { name: "Yahoo Finance", type: "News & OHLCV", key: "None", limit: "Delayed quotes", status: "Active" },
];

export default function AboutPage() {
  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-100 tracking-tight">
          SSFC Platform Architecture
        </h1>
        <p className="text-sm text-neutral-400 mt-1">
          Social Signal Financial Causality (v7) — 9-layer pipeline fusing social/news signals,
          Granger causality, HFT bot detection, and calibrated ensemble ML.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {LAYERS.map((layer) => (
          <Card key={layer.num} className="p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <Badge tone="accent" className="font-mono">{layer.num}</Badge>
              <h2 className="text-sm font-semibold text-neutral-100">{layer.label}</h2>
            </div>
            <p className="text-sm text-neutral-400 leading-relaxed">{layer.desc}</p>
            <div className="flex flex-wrap gap-1.5">
              {layer.techs.map((t) => (
                <Badge key={t} tone="neutral" className="font-mono">{t}</Badge>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Data Sources" subtitle="Upstream providers used by the ingestion layer" />
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[560px]">
            <thead>
              <tr className="border-b border-neutral-800 text-xs font-medium text-neutral-400">
                <th scope="col" className="px-6 py-3">Source</th>
                <th scope="col" className="px-4 py-3">Type</th>
                <th scope="col" className="px-4 py-3">API Key</th>
                <th scope="col" className="px-4 py-3">Limits</th>
                <th scope="col" className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80 text-sm">
              {DATA_SOURCES.map((s) => (
                <tr key={s.name}>
                  <td className="px-6 py-3 font-medium text-neutral-100">{s.name}</td>
                  <td className="px-4 py-3 text-neutral-400">{s.type}</td>
                  <td className="px-4 py-3 text-neutral-300">{s.key}</td>
                  <td className="px-4 py-3 text-neutral-400 font-mono text-xs">{s.limit}</td>
                  <td className="px-6 py-3">
                    <Badge tone="positive">{s.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <details className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <summary className="text-sm font-semibold text-neutral-100 cursor-pointer">
          Model & Scoring Formulas
        </summary>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-xs">
          <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800 space-y-1.5">
            <p className="font-medium text-neutral-200">Confidence Fusion Index</p>
            <code className="block font-mono text-blue-400">
              CFI = weighted(NLP, Cred, Causal, Vol, Agree, Div, Purity) - Penalties
            </code>
          </div>
          <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800 space-y-1.5">
            <p className="font-medium text-neutral-200">Granger Causality Null</p>
            <code className="block font-mono text-blue-400">
              H0: sentiment does not Granger-cause returns (p &lt; 0.05)
            </code>
          </div>
        </div>
      </details>

      <p className="text-xs text-neutral-500 border-t border-neutral-800 pt-4">
        Disclaimer: GVC / SSFC is an experimental research platform and does not provide financial advice.
      </p>
    </div>
  );
}
