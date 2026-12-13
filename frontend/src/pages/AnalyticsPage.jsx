import React, { useState } from "react";
import { BarChart3 } from "lucide-react";
import { runPrediction } from "../services/api";
import { Card, CardHeader, CardBody } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Badge } from "../components/ui/Badge";
import { EmptyState, ErrorBanner } from "../components/ui/StatusState";

function humanize(name) {
  return name
    .replace(/_/g, " ")
    .replace(/\b(rsi|macd|atr|adx|ma|obv|vwap|roc|ema)\b/gi, (s) => s.toUpperCase())
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function parseShapValues(shapObj) {
  if (!shapObj || typeof shapObj !== "object") return [];
  return Object.entries(shapObj)
    .map(([feature, value]) => ({ feature: humanize(feature), value: Number(value) }))
    .filter((s) => Math.abs(s.value) > 1e-6)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 12);
}

function ShapBar({ feature, value, max }) {
  const pct = Math.min(100, (Math.abs(value) / (max || 1)) * 100);
  const pos = value >= 0;

  return (
    <div className="flex items-center gap-3 py-1.5">
      <span className="text-xs text-neutral-300 w-40 flex-shrink-0 truncate">{feature}</span>
      <div className="flex-1 flex items-center gap-1.5">
        <div className="w-1/2 flex justify-end">
          {!pos && <div className="h-2.5 rounded-l bg-red-500" style={{ width: `${pct}%` }} />}
        </div>
        <div className="w-px h-4 bg-neutral-700" />
        <div className="w-1/2">
          {pos && <div className="h-2.5 rounded-r bg-emerald-500" style={{ width: `${pct}%` }} />}
        </div>
      </div>
      <span
        className={`text-xs font-mono tabular-nums w-16 text-right flex-shrink-0 ${
          pos ? "text-emerald-400" : "text-red-400"
        }`}
      >
        {pos ? "+" : ""}
        {value.toFixed(3)}
      </span>
    </div>
  );
}

export default function AnalyticsPage() {
  const [ticker, setTicker] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [timeframe, setTimeframe] = useState("1h");

  const run = async (e) => {
    e?.preventDefault();
    const clean = ticker.trim().toUpperCase();
    if (!clean) return;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const r = await runPrediction(clean);
      setResult(r);
    } catch (err) {
      setError(err.message || "Analysis failed");
    } finally {
      setRunning(false);
    }
  };

  const liveShapObj = result?.predictions?.[timeframe]?.shap?.shap_values;
  const shap = liveShapObj ? parseShapValues(liveShapObj) : [];
  const maxShap = shap.length ? Math.max(...shap.map((s) => Math.abs(s.value))) : 1;

  const posts = result?.scored_posts || [];
  const causality = result?.causality || {};
  const timelinePosts = posts
    .filter((p) => Math.abs(p.sentiment?.composite_score ?? 0) > 0.01)
    .sort(
      (a, b) =>
        Math.abs(b.sentiment?.composite_score ?? 0) - Math.abs(a.sentiment?.composite_score ?? 0)
    )
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-100 tracking-tight">Deep Analytics</h1>
          <p className="text-sm text-neutral-400 mt-1">
            SHAP feature attributions, Granger causality timeline, and v7 model metadata.
          </p>
        </div>

        <form onSubmit={run} className="flex items-center gap-2">
          <Input
            id="analytics-ticker-input"
            name="ticker"
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            placeholder="Ticker (e.g. TSLA)"
            aria-label="Ticker symbol"
            className="w-40 font-mono"
            maxLength={15}
          />
          <Button type="submit" disabled={running || !ticker.trim()}>
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
            {running ? "Analyzing..." : "Analyze"}
          </Button>
        </form>
      </div>

      <ErrorBanner message={error} onRetry={run} />

      {!result && !running && (
        <EmptyState
          icon={BarChart3}
          title="No analysis loaded"
          description="Enter a stock symbol above and click Analyze to inspect SHAP drivers and Granger causality."
        />
      )}

      {result && (
        <div className="space-y-6">
          {/* SHAP card */}
          <Card>
            <CardHeader
              title={`SHAP Feature Importance — ${result.ticker}`}
              subtitle={`Top drivers for ${timeframe} horizon`}
              action={
                <div className="flex items-center gap-1">
                  {["1h", "4h", "24h"].map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTimeframe(tf)}
                      className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors ${
                        timeframe === tf
                          ? "bg-neutral-800 text-neutral-100 border border-neutral-700"
                          : "text-neutral-400 hover:text-neutral-200"
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              }
            />
            <CardBody>
              {shap.length > 0 ? (
                <div className="space-y-1">
                  {shap.map((s) => (
                    <ShapBar key={s.feature} feature={s.feature} value={s.value} max={maxShap} />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-neutral-400 py-4 text-center">
                  No significant SHAP contributions returned for this timeframe.
                </p>
              )}
            </CardBody>
          </Card>

          {/* Granger summary & timeline */}
          <Card>
            <CardHeader
              title="Granger Causality Summary"
              action={
                <Badge tone={causality.significant ? "positive" : "neutral"}>
                  {causality.significant ? "Significant" : "Not Significant"}
                </Badge>
              }
            />
            <CardBody className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800">
                  <p className="text-xs text-neutral-400">Causality Score</p>
                  <p className="text-base font-semibold font-mono text-neutral-100 mt-1">
                    {((causality.causality_score ?? 0) * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800">
                  <p className="text-xs text-neutral-400">Optimal Lag</p>
                  <p className="text-base font-semibold font-mono text-neutral-100 mt-1">
                    {causality.lag_hours ?? 1}h
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800">
                  <p className="text-xs text-neutral-400">P-Value</p>
                  <p className="text-base font-semibold font-mono text-neutral-100 mt-1">
                    {causality.p_value !== undefined ? Number(causality.p_value).toFixed(4) : "—"}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800">
                  <p className="text-xs text-neutral-400">Direction</p>
                  <p className="text-base font-semibold font-mono text-neutral-100 mt-1">
                    {causality.causal_direction || "NEUTRAL"}
                  </p>
                </div>
              </div>

              {timelinePosts.length > 0 && (
                <div className="divide-y divide-neutral-800">
                  {timelinePosts.map((post, i) => {
                    const impact = post.sentiment?.composite_score ?? 0;
                    const pos = impact >= 0;
                    return (
                      <div key={i} className="py-3 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm text-neutral-200 line-clamp-2">{post.text}</p>
                          <p className="text-xs text-neutral-400 mt-1">
                            {post.source || post.platform} · Lag {causality.lag_hours ?? 1}h
                          </p>
                        </div>
                        <span
                          className={`text-xs font-mono font-semibold flex-shrink-0 ${
                            pos ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {pos ? "+" : ""}
                          {(impact * 100).toFixed(1)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>

          {/* Model details */}
          <Card>
            <CardHeader title="Model & Pipeline Internals" />
            <CardBody className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="space-y-2">
                <div className="flex justify-between py-1.5 border-b border-neutral-800">
                  <span className="text-neutral-400">Model Used</span>
                  <span className="font-mono text-neutral-100">{result.model_used || "xgb_rf_lgb_v7"}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-neutral-800">
                  <span className="text-neutral-400">Feature Vector</span>
                  <span className="font-mono text-neutral-100">36 dimensions (v7)</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-neutral-800">
                  <span className="text-neutral-400">Confidence Fusion Index</span>
                  <span className="font-mono text-neutral-100">
                    {result.confidence_fusion_index?.score != null
                      ? `${result.confidence_fusion_index.score.toFixed(1)} / 100`
                      : "—"}
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between py-1.5 border-b border-neutral-800">
                  <span className="text-neutral-400">Sentiment Engine</span>
                  <span className="font-mono text-neutral-100">FinBERT + VADER + Lexicon</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-neutral-800">
                  <span className="text-neutral-400">Posts Analyzed</span>
                  <span className="font-mono text-neutral-100">{result.posts_analyzed ?? 0}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-neutral-800">
                  <span className="text-neutral-400">Horizons</span>
                  <span className="font-mono text-neutral-100">1h · 4h · 24h</span>
                </div>
              </div>
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
