import React, { useState } from "react";
import { Lightbulb, Send, Loader2, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { runWhatIf } from "../services/api";

const SUGGESTIONS = [
  "What if the Fed raises rates by 50 basis points?",
  "What if China imposes semiconductor export ban?",
  "What if OPEC cuts oil production by 2 million barrels?",
  "What if Russia escalates in Eastern Europe?",
  "What if US imposes new sanctions on Iran?",
];

function ImpactRow({ item }) {
  const isPos = item["24h"]?.startsWith("+");
  const isNeg = item["24h"]?.startsWith("-");
  const trendColor = isPos ? "text-emerald-400" : isNeg ? "text-red-400" : "text-amber-400";
  const Icon = isPos ? TrendingUp : isNeg ? TrendingDown : Minus;

  return (
    <div className="flex items-center gap-3 py-2 border-b border-white/5 last:border-0">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <Icon className={`w-3.5 h-3.5 ${trendColor} flex-shrink-0`} />
        <span className="text-xs text-gray-300 truncate">{item.sector}</span>
      </div>
      <div className="flex gap-3 text-xs font-mono">
        <span className="text-gray-600 w-12 text-right">{item["1h"]}</span>
        <span className="text-gray-500 w-12 text-right">{item["4h"]}</span>
        <span className={`font-bold w-14 text-right ${trendColor}`}>{item["24h"]}</span>
        <span className={`w-10 text-right ${
          item.confidence >= 75 ? "text-emerald-400" :
          item.confidence >= 55 ? "text-amber-400" : "text-gray-500"
        }`}>{item.confidence}%</span>
      </div>
    </div>
  );
}

export default function WhatIfSimulator({ ticker = "" }) {
  const [scenario, setScenario] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const text = scenario.trim();
    if (!text) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await runWhatIf(text, ticker);
      setResult(data);
    } catch (err) {
      setError(err.message || "Simulation failed");
    } finally {
      setLoading(false);
    }
  };

  const useSuggestion = (s) => {
    setScenario(s);
    setResult(null);
    setError(null);
  };

  return (
    <div className="glass-card p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Lightbulb className="w-4 h-4 text-primary-400" />
        <h3 className="text-sm font-semibold text-gray-300">What-If Simulator</h3>
        <span className="ml-auto text-[10px] text-gray-600">Hypothetical Event Analysis</span>
      </div>

      {/* Input */}
      <form id="whatif-form" onSubmit={handleSubmit} className="space-y-3">
        <div className="relative">
          <textarea
            id="whatif-input"
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            placeholder="Describe a hypothetical scenario... e.g. 'What if China sanctions semiconductor exports?'"
            className="w-full bg-dark-800/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-gray-200 placeholder-gray-600 resize-none focus:outline-none focus:border-primary-500/50 transition-all"
            rows={3}
            maxLength={500}
          />
          <span className="absolute bottom-2 right-3 text-[10px] text-gray-700 font-mono">
            {scenario.length}/500
          </span>
        </div>

        {/* Suggestions */}
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              id={`whatif-suggestion-${SUGGESTIONS.indexOf(s)}`}
              onClick={() => useSuggestion(s)}
              className="text-[10px] text-gray-500 hover:text-primary-400 bg-white/[0.03] hover:bg-primary-500/10 px-2.5 py-1 rounded-lg border border-white/5 hover:border-primary-500/20 transition-all"
            >
              {s.length > 40 ? s.slice(0, 40) + "…" : s}
            </button>
          ))}
        </div>

        <button
          id="whatif-submit"
          type="submit"
          disabled={loading || !scenario.trim()}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-600/80 hover:bg-primary-600 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-all"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          {loading ? "Simulating..." : "Run Simulation"}
        </button>
      </form>

      {/* Error */}
      {error && (
        <div className="text-xs text-red-400 bg-red-400/5 border border-red-400/15 rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-4 animate-float-up">
          {/* Summary */}
          {result.summary && (
            <div className="text-xs text-gray-300 bg-primary-500/5 border border-primary-500/20 rounded-xl px-4 py-3 leading-relaxed">
              {result.summary}
            </div>
          )}

          {/* Sector impact table */}
          <div>
            <div className="flex items-center gap-2 justify-between mb-2">
              <span className="text-[10px] text-gray-600 uppercase tracking-wider">Sector Impact</span>
              <div className="flex gap-3 text-[10px] text-gray-600 font-mono">
                <span className="w-12 text-right">1h</span>
                <span className="w-12 text-right">4h</span>
                <span className="w-14 text-right font-bold">24h</span>
                <span className="w-10 text-right">Conf</span>
              </div>
            </div>
            {result.sector_impacts?.map((item, i) => (
              <ImpactRow key={item.sector} item={item} />
            ))}
          </div>

          {/* Risk + entities */}
          <div className="flex gap-3 flex-wrap">
            {result.risk_tier && (
              <span className={`text-[10px] px-2.5 py-1 rounded-full font-mono border ${
                result.risk_tier === "CRITICAL" ? "text-red-400 border-red-400/30 bg-red-400/10" :
                result.risk_tier === "HIGH" ? "text-orange-400 border-orange-400/30 bg-orange-400/10" :
                result.risk_tier === "MEDIUM" ? "text-amber-400 border-amber-400/30 bg-amber-400/10" :
                "text-emerald-400 border-emerald-400/30 bg-emerald-400/10"
              }`}>
                Risk: {result.risk_tier}
              </span>
            )}
            {result.analysis?.ultimatum?.ultimatum_detected && (
              <span className="text-[10px] px-2.5 py-1 rounded-full font-mono border text-red-400 border-red-400/30 bg-red-400/10">
                ⚠️ Ultimatum Detected
              </span>
            )}
            {result.analysis?.entities?.sectors?.slice(0, 3).map((s) => (
              <span key={s} className="text-[10px] px-2.5 py-1 rounded-full font-mono border text-primary-400 border-primary-400/30 bg-primary-400/10">
                {s}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
