import React from "react";
import {
  Brain, Zap, Link2, Bot, Shield, BarChart3,
  Globe2, Layers, Activity, Database, GitBranch, Info
} from "lucide-react";

const LAYERS = [
  {
    num: "L1", icon: Database, color: "#3b82f6",
    label: "Data Ingestion",
    desc: "Multi-source parallel ingestion from GDELT, Google News RSS, StockTwits (public API), Reddit/WSB via PRAW, and Yahoo Finance news. Deduplication by title hash. Typical yield: 50–100 articles per ticker.",
    techs: ["GDELT", "Google News RSS", "StockTwits API", "Reddit PRAW", "yfinance"],
  },
  {
    num: "L2", icon: Brain, color: "#8b5cf6",
    label: "NLP & Signal Extraction",
    desc: "3-tier FinBERT backend (direct HuggingFace → mirror → fallback). Falls back to enhanced VADER + TextBlob + 60-term Financial Lexicon. Ultimatum detector flags If/Then geopolitical threat language. Named-entity extraction maps text to sectors and countries.",
    techs: ["FinBERT", "VADER", "TextBlob", "Financial Lexicon", "SpaCy NER"],
  },
  {
    num: "L3", icon: Shield, color: "#10b981",
    label: "Credibility Scoring",
    desc: "Authority filter identifies verified sources: CEOs, regulatory bodies, official company accounts. Unverified news receives a calibrated baseline credibility (0.45). StockTwits verified accounts score 0.85.",
    techs: ["Authority DB", "Credibility Filter", "Engagement Weighting"],
  },
  {
    num: "L4", icon: Link2, color: "#f59e0b",
    label: "Granger Causality AI",
    desc: "statsmodels grangercausalitytests builds an aligned sentiment × price-return time-series with ±1hr matching window. Tests lags 1–4h. P<0.05 = statistically significant causal link. Falls back to multi-lag correlation if overlap is insufficient.",
    techs: ["statsmodels", "F-test", "Multi-lag correlation", "±1hr window match"],
  },
  {
    num: "L5", icon: BarChart3, color: "#06b6d4",
    label: "Prediction Engine",
    desc: "18-feature XGBoost model trained on historical signal/price pairs. Outputs directional probability for 1h / 4h / 24h timeframes. Falls back to weighted linear formula (sentiment 35% · technical 30% · causality 12% · ultimatum 5%).",
    techs: ["XGBoost", "18-feature vector", "MACD", "Bollinger Bands", "RSI"],
  },
  {
    num: "L6", icon: Bot, color: "#ef4444",
    label: "HFT Bot Detection",
    desc: "Detects abnormal volume spikes, unnatural posting velocity, and coordinated front-running patterns. Flags HFT activity before a predicted market move.",
    techs: ["Volume Z-score", "Timing analysis", "Velocity detection"],
  },
  {
    num: "L7", icon: Zap, color: "#a855f7",
    label: "SHAP Explainability",
    desc: "SHAP TreeExplainer decomposes XGBoost output into per-feature contribution scores. Each prediction comes with a ranked explanation of which signals drove the forecast.",
    techs: ["SHAP", "TreeExplainer", "Feature attribution"],
  },
  {
    num: "L8", icon: Activity, color: "#f97316",
    label: "Confidence Fusion Index",
    desc: "CFI = NLP_Score × Credibility_Score × Causality_Score → [0, 100]. A high CFI means the causal chain from news to price move is mathematically verified and the sources are credible.",
    techs: ["CFI formula", "Noise score", "Ultimatum weight"],
  },
];

const DATA_SOURCES = [
  { name: "GDELT", type: "News events", key: "None", limit: "429 rate limit", status: "⚠️" },
  { name: "Google News", type: "RSS feed",    key: "None", limit: "None",          status: "✅" },
  { name: "StockTwits",  type: "Social feed", key: "None", limit: "200/hr",        status: "✅" },
  { name: "Reddit PRAW", type: "Forum posts", key: "Free", limit: "60/min",        status: "✅" },
  { name: "Yahoo Finance",type:"Stock news",  key: "None", limit: "None",          status: "✅" },
  { name: "Reuters RSS", type: "News wire",   key: "None", limit: "None",          status: "✅" },
  { name: "yfinance",    type: "Price data",  key: "None", limit: "None",          status: "✅" },
];

function LayerCard({ layer, idx }) {
  const Icon = layer.icon;
  return (
    <div
      className="card p-5 hover-lift animate-fade-in"
      style={{ animationDelay: `${idx * 0.06}s`, borderLeft: `2px solid ${layer.color}40` }}
    >
      <div className="flex items-start gap-4">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: `${layer.color}18`, border: `1px solid ${layer.color}30` }}
        >
          <Icon className="w-5 h-5" style={{ color: layer.color }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span
              className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded"
              style={{ background: `${layer.color}20`, color: layer.color }}
            >
              {layer.num}
            </span>
            <h3 className="font-semibold text-white">{layer.label}</h3>
          </div>
          <p className="text-sm text-gray-400 leading-relaxed mb-3">{layer.desc}</p>
          <div className="flex flex-wrap gap-1.5">
            {layer.techs.map(t => (
              <span key={t} className="text-[10px] px-2 py-0.5 rounded-md font-mono"
                    style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "#9ca3af" }}>
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AboutPage() {
  return (
    <div className="space-y-8 animate-fade-in max-w-5xl">
      {/* Hero */}
      <div className="card-bright p-8 card-glow">
        <div className="flex items-start gap-5">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0"
            style={{ background: "linear-gradient(135deg, #2563eb, #7c3aed)", boxShadow: "0 0 30px rgba(37,99,235,0.4)" }}
          >
            <Brain className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold gradient-text mb-2">SSFC Platform</h1>
            <p className="text-gray-300 text-base leading-relaxed">
              <strong className="text-white">Social Signal Financial Causality</strong> — an 8-layer causal AI pipeline that
              mathematically proves whether a geopolitical news event <em>caused</em> a specific stock price movement,
              using Granger causality, FinBERT sentiment analysis, and HFT bot detection.
            </p>
            <div className="flex flex-wrap gap-2 mt-4">
              {["Granger Causality", "FinBERT NLP", "XGBoost", "SHAP", "HFT Detection", "Confidence Fusion"].map(tag => (
                <span key={tag} className="badge badge-neutral text-[10px]">{tag}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Architecture overview */}
      <div>
        <h2 className="text-xl font-bold text-white mb-1">8-Layer Pipeline Architecture</h2>
        <p className="text-sm text-gray-400 mb-5">
          Each layer transforms raw data into increasingly refined financial intelligence.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {LAYERS.map((layer, i) => <LayerCard key={layer.num} layer={layer} idx={i} />)}
        </div>
      </div>

      {/* Data sources table */}
      <div>
        <h2 className="text-xl font-bold text-white mb-1">Data Sources</h2>
        <p className="text-sm text-gray-400 mb-4">All sources are free-tier or no-key-required.</p>
        <div className="card overflow-hidden">
          <table className="data-table">
            <thead>
              <tr>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">API Key</th>
                <th className="px-4 py-3">Rate Limit</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {DATA_SOURCES.map((s, i) => (
                <tr key={s.name} className="animate-fade-in" style={{ animationDelay: `${i * 0.04}s` }}>
                  <td className="px-4 py-3 font-semibold text-white text-sm">{s.name}</td>
                  <td className="px-4 py-3 text-gray-400">{s.type}</td>
                  <td className="px-4 py-3">{s.key}</td>
                  <td className="px-4 py-3">{s.limit}</td>
                  <td className="px-4 py-3">{s.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Key formulas */}
      <div>
        <h2 className="text-xl font-bold text-white mb-1">Key Formulas</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              title: "Confidence Fusion Index",
              formula: "CFI = NLP × Credibility × Causality",
              desc: "Ranges 0–100. A score ≥70 indicates a mathematically verified causal chain.",
            },
            {
              title: "Weighted Prediction (fallback)",
              formula: "P = 0.35s + 0.30t + 0.12c + 0.10v + 0.08f + 0.05u",
              desc: "s=sentiment, t=technical, c=causality, v=volume, f=fundamentals, u=ultimatum",
            },
            {
              title: "Granger Causality Test",
              formula: "H₀: sentiment does NOT Granger-cause price",
              desc: "F-test p < 0.05 rejects H₀ → statistically significant causal link confirmed.",
            },
            {
              title: "Sentiment Composite",
              formula: "S = α·FinBERT + β·VADER + γ·Lexicon",
              desc: "α=0.6, β=0.25, γ=0.15 when FinBERT available; α=0 with enhanced VADER fallback.",
            },
          ].map(f => (
            <div key={f.title} className="card p-5">
              <h3 className="font-semibold text-white mb-2">{f.title}</h3>
              <code className="block text-blue-400 font-mono text-sm bg-blue-400/5 border border-blue-400/10 rounded-lg px-3 py-2 mb-2">
                {f.formula}
              </code>
              <p className="text-xs text-gray-400">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Disclaimer */}
      <div
        className="flex items-start gap-3 p-4 rounded-xl"
        style={{ background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)" }}
      >
        <Info className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-red-300/70">
          <strong className="text-red-300">Disclaimer:</strong> SSFC is an experimental research platform.
          All predictions are for educational and research purposes only. Do not use SSFC output for actual
          investment decisions. Past causal relationships do not guarantee future price movements.
        </p>
      </div>
    </div>
  );
}
