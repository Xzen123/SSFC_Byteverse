import React, { useState } from "react";
import { Lightbulb, Send, Loader2, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { runWhatIf } from "../services/api";
import { Card, CardHeader, CardBody } from "./ui/Card";
import { Button } from "./ui/Button";
import { Textarea } from "./ui/Input";
import { ErrorBanner } from "./ui/StatusState";

const SUGGESTIONS = [
  "What if the Fed raises rates by 50 basis points?",
  "What if China imposes a semiconductor export ban?",
  "What if OPEC cuts oil production by 2 million barrels?",
  "What if US imposes new energy sanctions?",
];

function ImpactRow({ item }) {
  const isPos = item["24h"]?.startsWith("+");
  const isNeg = item["24h"]?.startsWith("-");
  const trendColor = isPos ? "text-emerald-400" : isNeg ? "text-red-400" : "text-amber-400";
  const Icon = isPos ? TrendingUp : isNeg ? TrendingDown : Minus;

  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-neutral-800/80 last:border-0">
      <div className="flex items-center gap-2 min-w-0">
        <Icon className={`w-3.5 h-3.5 ${trendColor} flex-shrink-0`} aria-hidden="true" />
        <span className="text-sm text-neutral-200 truncate">{item.sector}</span>
      </div>
      <div className="flex items-center gap-3 text-xs font-mono tabular-nums flex-shrink-0">
        <span className="text-neutral-400 w-12 text-right">{item["1h"]}</span>
        <span className="text-neutral-400 w-12 text-right hidden sm:inline">{item["4h"]}</span>
        <span className={`font-semibold w-14 text-right ${trendColor}`}>{item["24h"]}</span>
        <span className="text-neutral-300 w-10 text-right">{item.confidence}%</span>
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

  return (
    <Card>
      <CardHeader
        title="What-If Simulator"
        subtitle="Test hypothetical macro or geopolitical scenarios"
        icon={Lightbulb}
      />
      <CardBody className="space-y-4">
        <form id="whatif-form" onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <Textarea
              id="whatif-input"
              name="scenario"
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              placeholder="Describe a hypothetical event (e.g., Fed raises rates by 50 bps)..."
              rows={3}
              maxLength={500}
              aria-label="Hypothetical market scenario"
            />
            <p className="text-xs font-mono text-neutral-500 text-right">{scenario.length}/500</p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s, idx) => (
              <button
                key={s}
                id={`whatif-suggestion-${idx}`}
                type="button"
                onClick={() => {
                  setScenario(s);
                  setResult(null);
                  setError(null);
                }}
                className="text-xs text-neutral-400 hover:text-neutral-100 bg-neutral-950 border border-neutral-800 hover:border-neutral-700 px-2.5 py-1 rounded-md transition-colors text-left"
              >
                {s}
              </button>
            ))}
          </div>

          <Button id="whatif-submit" type="submit" size="sm" disabled={loading || !scenario.trim()}>
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {loading ? "Simulating..." : "Run simulation"}
          </Button>
        </form>

        <ErrorBanner title="Simulation error" message={error} />

        {result && (
          <div className="space-y-4 pt-2 border-t border-neutral-800">
            {result.summary && (
              <p className="text-xs text-neutral-300 bg-neutral-950 border border-neutral-800 rounded-lg px-3.5 py-2.5 leading-relaxed">
                {result.summary}
              </p>
            )}

            <div>
              <div className="flex items-center justify-between text-xs text-neutral-500 pb-2 border-b border-neutral-800">
                <span>Sector</span>
                <div className="flex items-center gap-3 font-mono">
                  <span className="w-12 text-right">1h</span>
                  <span className="w-12 text-right hidden sm:inline">4h</span>
                  <span className="w-14 text-right">24h</span>
                  <span className="w-10 text-right">Conf</span>
                </div>
              </div>
              {result.sector_impacts?.map((item) => (
                <ImpactRow key={item.sector} item={item} />
              ))}
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
