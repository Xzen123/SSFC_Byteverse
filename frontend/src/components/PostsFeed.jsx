import React, { useEffect, useState, useMemo } from "react";
import { MessageSquare, ExternalLink, CheckCircle2, AlertCircle, ChevronDown, ChevronUp } from "lucide-react";
import { fetchPosts } from "../services/api";
import { Card, CardHeader, CardBody } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";

function relativeTime(tsStr) {
  if (!tsStr) return "";
  try {
    const d = new Date(tsStr);
    const diff = (Date.now() - d.getTime()) / 1000;
    if (Number.isNaN(diff)) return "";
    if (diff < 60) return `${Math.max(0, Math.floor(diff))}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  } catch {
    return "";
  }
}

function PostCard({ post, expanded, onToggle }) {
  const sentiment = post.sentiment || {};
  const authority = post.authority || {};
  const score = sentiment.composite_score ?? 0;
  const cred = authority.credibility_score ?? post.credibility_hint ?? 0.45;
  const platform = post.platform || "news";
  const ts = post.published_at || post.timestamp || post.created_at;
  const url = post.url || post.link;
  const isUlt = post.ultimatum?.detected || post.ultimatum?.ultimatum_detected;

  const tone = score > 0.1 ? "positive" : score < -0.1 ? "negative" : "warning";
  const textColor = score > 0.1 ? "text-emerald-400" : score < -0.1 ? "text-red-400" : "text-amber-400";

  return (
    <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3.5 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge tone="neutral" className="font-mono uppercase">{platform}</Badge>
            <span className="text-neutral-400 truncate max-w-[180px]">{post.source || "Source"}</span>
            {ts && <span className="text-neutral-500 font-mono">{relativeTime(ts)}</span>}
            {isUlt && <Badge tone="negative">Ultimatum</Badge>}
          </div>
          <p className="text-sm text-neutral-200 leading-relaxed">{post.text}</p>
        </div>

        <div className="text-right flex-shrink-0 space-y-1">
          <p className={`text-xs font-mono font-semibold ${textColor}`}>
            {score >= 0 ? "+" : ""}
            {score.toFixed(2)}
          </p>
          <p className="text-xs font-mono text-neutral-400">{Math.round(cred * 100)}% cred</p>
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={onToggle}
          className="inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-200"
        >
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {expanded ? "Hide scores" : "Score breakdown"}
        </button>

        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
          >
            Source <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        )}
      </div>

      {expanded && (
        <div className="pt-2 border-t border-neutral-800 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
          {sentiment.finbert_score !== undefined && sentiment.finbert_score !== null && (
            <div className="p-2 rounded bg-neutral-900">
              <span className="text-neutral-400">FinBERT: </span>
              <span className="font-mono text-neutral-100">{sentiment.finbert_score.toFixed(2)}</span>
            </div>
          )}
          {sentiment.vader_score !== undefined && sentiment.vader_score !== null && (
            <div className="p-2 rounded bg-neutral-900">
              <span className="text-neutral-400">VADER: </span>
              <span className="font-mono text-neutral-100">{sentiment.vader_score.toFixed(2)}</span>
            </div>
          )}
          {sentiment.lexicon_score !== undefined && sentiment.lexicon_score !== null && (
            <div className="p-2 rounded bg-neutral-900">
              <span className="text-neutral-400">Lexicon: </span>
              <span className="font-mono text-neutral-100">{sentiment.lexicon_score.toFixed(2)}</span>
            </div>
          )}
          <div className="p-2 rounded bg-neutral-900">
            <span className="text-neutral-400">Label: </span>
            <Badge tone={tone}>{sentiment.label || "NEUTRAL"}</Badge>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PostsFeed({
  ticker,
  postsAnalyzed = 0,
  reasoning = [],
  anomalies = [],
  conflicts = [],
  initialPosts = [],
}) {
  const [posts, setPosts] = useState(initialPosts);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("posts");
  const [expandedIdx, setExpandedIdx] = useState(null);
  const [filter, setFilter] = useState("ALL");
  const [sortKey, setSortKey] = useState("score");
  const [showCount, setShowCount] = useState(8);

  useEffect(() => {
    if (!ticker || initialPosts?.length > 0) return;
    let active = true;
    setLoading(true);
    fetchPosts(ticker, 30)
      .then((data) => {
        if (active) setPosts(data.posts || data || []);
      })
      .catch(() => {
        if (active) setPosts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ticker, initialPosts]);

  useEffect(() => {
    if (initialPosts?.length > 0) setPosts(initialPosts);
  }, [initialPosts]);

  const displayPosts = useMemo(() => {
    let list = [...posts];
    if (filter !== "ALL") {
      list = list.filter((p) => {
        const s = p.sentiment?.composite_score ?? 0;
        if (filter === "POSITIVE") return s > 0.05;
        if (filter === "NEGATIVE") return s < -0.05;
        return s >= -0.05 && s <= 0.05;
      });
    }
    list.sort((a, b) => {
      if (sortKey === "cred") {
        const ca = a.authority?.credibility_score ?? a.credibility_hint ?? 0;
        const cb = b.authority?.credibility_score ?? b.credibility_hint ?? 0;
        return cb - ca;
      }
      if (sortKey === "time") {
        return (
          new Date(b.published_at || b.timestamp || 0) -
          new Date(a.published_at || a.timestamp || 0)
        );
      }
      return (
        Math.abs(b.sentiment?.composite_score ?? 0) -
        Math.abs(a.sentiment?.composite_score ?? 0)
      );
    });
    return list;
  }, [posts, filter, sortKey]);

  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Signal Intelligence"
        subtitle={postsAnalyzed > 0 ? `${postsAnalyzed} posts analyzed` : undefined}
        icon={MessageSquare}
      />

      <CardBody className="space-y-4">
        <div className="flex gap-1 border border-neutral-800 rounded-lg p-1 bg-neutral-950">
          {[
            { id: "posts", label: `Posts (${posts.length})` },
            { id: "reasoning", label: `Reasoning (${reasoning.length})` },
            { id: "conflicts", label: `Anomalies (${anomalies.length + conflicts.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 py-1 text-xs font-medium rounded-md transition-colors ${
                tab === t.id ? "bg-neutral-800 text-neutral-100" : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "posts" && (
          <div className="space-y-3">
            {posts.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1">
                  {["ALL", "POSITIVE", "NEGATIVE", "NEUTRAL"].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFilter(f)}
                      className={`px-2 py-1 rounded-md transition-colors ${
                        filter === f
                          ? "bg-neutral-800 text-neutral-100 border border-neutral-700"
                          : "text-neutral-400 hover:text-neutral-200"
                      }`}
                    >
                      {f === "ALL" ? "All" : f === "POSITIVE" ? "Bullish" : f === "NEGATIVE" ? "Bearish" : "Neutral"}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 text-neutral-400">
                  <span>Sort:</span>
                  {[
                    { id: "score", label: "Impact" },
                    { id: "cred", label: "Credibility" },
                    { id: "time", label: "Recent" },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSortKey(s.id)}
                      className={`px-2 py-0.5 rounded ${
                        sortKey === s.id ? "text-blue-400 font-medium" : "hover:text-neutral-200"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 rounded-lg bg-neutral-800/70 animate-pulse" />
                ))}
              </div>
            ) : displayPosts.length > 0 ? (
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                {displayPosts.slice(0, showCount).map((post, i) => (
                  <PostCard
                    key={`${post.url || post.text?.slice(0, 24)}-${i}`}
                    post={post}
                    expanded={expandedIdx === i}
                    onToggle={() => setExpandedIdx(expandedIdx === i ? null : i)}
                  />
                ))}
                {displayPosts.length > showCount && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowCount((c) => c + 8)}
                    className="w-full"
                  >
                    Show {Math.min(8, displayPosts.length - showCount)} more
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-xs text-neutral-400 text-center py-6">No posts match this filter.</p>
            )}
          </div>
        )}

        {tab === "reasoning" && (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {reasoning.length > 0 ? (
              reasoning.map((r, i) => (
                <div key={i} className="flex items-start gap-2.5 p-3 rounded-lg bg-neutral-950 border border-neutral-800">
                  <CheckCircle2 className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-xs text-neutral-300 leading-relaxed">{r}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-neutral-400 text-center py-6">No reasoning items returned.</p>
            )}
          </div>
        )}

        {tab === "conflicts" && (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {conflicts.map((c, i) => (
              <div key={`c-${i}`} className="flex items-start gap-2.5 p-3 rounded-lg bg-neutral-950 border border-amber-800/50">
                <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-xs font-medium text-amber-300">Signal Conflict — {c.timeframe}</p>
                  <p className="text-xs text-neutral-400 mt-0.5">{c.detail}</p>
                </div>
              </div>
            ))}
            {anomalies.map((a, i) => (
              <div key={`a-${i}`} className="flex items-start gap-2.5 p-3 rounded-lg bg-neutral-950 border border-red-800/50">
                <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-xs font-medium text-red-300">High-Impact Anomaly</p>
                  <p className="text-xs text-neutral-400 mt-0.5">{a.text}</p>
                </div>
              </div>
            ))}
            {conflicts.length === 0 && anomalies.length === 0 && (
              <p className="text-xs text-neutral-400 text-center py-6">No conflicts or anomalies detected.</p>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
