import React, { useEffect, useState } from "react";
import { MessageSquare, Star, AlertOctagon, AlertCircle, CheckCircle2, ExternalLink } from "lucide-react";
import { fetchPosts } from "../services/api";

function SentimentDot({ label }) {
  const config = {
    POSITIVE: "bg-emerald-400",
    NEGATIVE: "bg-red-400",
    NEUTRAL: "bg-amber-400",
  };
  return <span className={`w-2 h-2 rounded-full ${config[label] || config.NEUTRAL} flex-shrink-0`} />;
}

function PostCard({ post }) {
  const sentiment = post.sentiment || {};
  const authority = post.authority || {};
  const score = sentiment.composite_score || 0;
  const scoreColor = score > 0.15 ? "text-emerald-400" : score < -0.15 ? "text-red-400" : "text-amber-400";

  return (
    <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5 hover:border-primary-500/20 transition-all group">
      <div className="flex items-start gap-2.5">
        <SentimentDot label={sentiment.label} />
        <div className="flex-1 min-w-0">
          <p className="text-xs text-gray-300 leading-relaxed line-clamp-2">{post.text}</p>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <span className="text-[10px] text-gray-600 font-mono">{post.source || post.author}</span>
            {authority.name && (
              <span className="text-[10px] text-primary-400 bg-primary-400/10 px-1.5 py-0.5 rounded-md border border-primary-400/15">
                {authority.name}
              </span>
            )}
            {authority.credibility_score && (
              <span className="text-[10px] text-gray-500">
                Cred: <span className="font-mono text-gray-400">{(authority.credibility_score * 100).toFixed(0)}%</span>
              </span>
            )}
            <span className={`ml-auto text-[10px] font-mono font-bold ${scoreColor}`}>
              {score >= 0 ? "+" : ""}{score.toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PostsFeed({ ticker, postsAnalyzed, reasoning = [], anomalies = [], conflicts = [] }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("reasoning");

  useEffect(() => {
    if (!ticker) return;
    setLoading(true);
    fetchPosts(ticker, 15)
      .then((data) => setPosts(data.posts || []))
      .catch(() => setPosts([]))
      .finally(() => setLoading(false));
  }, [ticker]);

  const TABS = [
    { id: "reasoning", label: "AI Reasoning", count: reasoning.length },
    { id: "posts", label: "Authority Posts", count: posts.length },
    { id: "alerts", label: "Alerts", count: anomalies.length + conflicts.length },
  ];

  return (
    <div className="glass-card p-6 space-y-4">
      <div className="flex items-center gap-2">
        <MessageSquare className="w-4 h-4 text-primary-400" />
        <h3 className="text-sm font-semibold text-gray-300">Signal Intelligence</h3>
        {postsAnalyzed > 0 && (
          <span className="ml-auto text-xs text-gray-500">
            {postsAnalyzed} posts analyzed
          </span>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-dark-800/60 p-1 rounded-xl">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`flex-1 text-xs py-1.5 px-2 rounded-lg font-medium transition-all duration-200 ${
              tab === t.id
                ? "bg-primary-600/80 text-white shadow-sm"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            {t.label}
            {t.count > 0 && (
              <span className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full ${
                tab === t.id ? "bg-white/20" : "bg-white/5"
              }`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
        {/* AI Reasoning */}
        {tab === "reasoning" && (
          reasoning.length > 0 ? reasoning.map((r, i) => (
            <div key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-white/[0.02] border border-white/5">
              <CheckCircle2 className="w-3.5 h-3.5 text-primary-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-gray-400 leading-relaxed">{r}</p>
            </div>
          )) : (
            <p className="text-xs text-gray-600 text-center py-8">No reasoning data available</p>
          )
        )}

        {/* Authority Posts */}
        {tab === "posts" && (
          loading ? (
            <div className="space-y-2">
              {[1,2,3].map(i => <div key={i} className="skeleton h-16 w-full" />)}
            </div>
          ) : posts.length > 0 ? (
            posts.map((p, i) => <PostCard key={i} post={p} />)
          ) : (
            <p className="text-xs text-gray-600 text-center py-8">No authority posts found</p>
          )
        )}

        {/* Alerts */}
        {tab === "alerts" && (
          <div className="space-y-2">
            {conflicts.map((c, i) => (
              <div key={i} className="flex items-start gap-2 p-3 rounded-lg bg-amber-400/5 border border-amber-400/15">
                <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-amber-400">Signal Conflict — {c.timeframe}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{c.detail}</p>
                </div>
              </div>
            ))}
            {anomalies.map((a, i) => (
              <div key={i} className="flex items-start gap-2 p-3 rounded-lg bg-red-400/5 border border-red-400/15">
                <AlertOctagon className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-red-400">High-Impact Anomaly</p>
                  <p className="text-xs text-gray-400 mt-0.5">{a.text}...</p>
                  <p className="text-[10px] text-red-400/60 mt-1">{a.engagement_ratio}× avg engagement</p>
                </div>
              </div>
            ))}
            {conflicts.length === 0 && anomalies.length === 0 && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-400/5 border border-emerald-400/15">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <p className="text-xs text-emerald-400">No conflicts or anomalies detected</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
