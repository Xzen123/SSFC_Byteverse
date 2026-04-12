import React, { useEffect, useState, useMemo } from "react";
import {
  MessageSquare, Star, AlertOctagon, AlertCircle, CheckCircle2,
  ExternalLink, TrendingUp, TrendingDown, Minus, Shield, Bot,
  Zap, Filter, ChevronDown, ChevronUp, BarChart2, Globe2
} from "lucide-react";
import { fetchPosts } from "../services/api";

/* ── Helpers ─────────────────────────────────────────────────────────── */
function scoreColor(s) {
  if (s >  0.3) return "#34d399"; // green
  if (s >  0.1) return "#6ee7b7";
  if (s < -0.3) return "#f87171"; // red
  if (s < -0.1) return "#fca5a5";
  return "#f59e0b"; // amber neutral
}
function scoreBg(s) {
  if (s >  0.1) return "rgba(52,211,153,0.08)";
  if (s < -0.1) return "rgba(248,113,113,0.08)";
  return "rgba(245,158,11,0.06)";
}
function scoreBorder(s) {
  if (s >  0.1) return "rgba(52,211,153,0.20)";
  if (s < -0.1) return "rgba(248,113,113,0.20)";
  return "rgba(245,158,11,0.15)";
}
function credColor(c) {
  if (c >= 0.80) return "#34d399";
  if (c >= 0.65) return "#60a5fa";
  if (c >= 0.50) return "#f59e0b";
  return "#6b7280";
}
function credLabel(c) {
  if (c >= 0.80) return "Verified";
  if (c >= 0.65) return "High";
  if (c >= 0.50) return "Baseline";
  return "Low";
}
function sentIcon(label) {
  if (label === "POSITIVE" || label === "BULLISH")
    return <TrendingUp className="w-3 h-3" style={{ color: "#34d399" }} />;
  if (label === "NEGATIVE" || label === "BEARISH")
    return <TrendingDown className="w-3 h-3" style={{ color: "#f87171" }} />;
  return <Minus className="w-3 h-3" style={{ color: "#f59e0b" }} />;
}

function relativeTime(tsStr) {
  if (!tsStr) return "";
  try {
    const d = new Date(tsStr);
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return `${Math.floor(diff)}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  } catch {
    return "";
  }
}

/* ── Score Score Bar (inline mini-bar) ──────────────────────────────────── */
function ScoreBar({ value, max = 1 }) {
  const pct = Math.abs(value / (max || 1)) * 100;
  const pos = value >= 0;
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex-1 flex items-center h-1.5 gap-0.5">
        <div className="w-1/2 flex justify-end">
          {!pos && (
            <div className="h-1.5 rounded-l-full"
              style={{ width: `${pct}%`, background: "#f87171" }} />
          )}
        </div>
        <div className="w-px h-3 bg-white/10" />
        <div className="w-1/2">
          {pos && (
            <div className="h-1.5 rounded-r-full"
              style={{ width: `${pct}%`, background: "#34d399" }} />
          )}
        </div>
      </div>
      <span className="text-[10px] font-mono w-10 text-right flex-shrink-0"
        style={{ color: scoreColor(value) }}>
        {value >= 0 ? "+" : ""}{value.toFixed(3)}
      </span>
    </div>
  );
}

/* ── Credibility Ring ──────────────────────────────────────────────────── */
function CredRing({ score }) {
  const pct = Math.round((score || 0) * 100);
  const c = credColor(score);
  const r = 10, stroke = 2.5;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  return (
    <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
      <svg width="28" height="28" viewBox="0 0 28 28">
        <circle cx="14" cy="14" r={r} fill="none"
          stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
        <circle cx="14" cy="14" r={r} fill="none"
          stroke={c} strokeWidth={stroke}
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          transform="rotate(-90 14 14)"
          style={{ transition: "stroke-dasharray 0.5s ease" }}
        />
        <text x="14" y="17.5" textAnchor="middle"
          fontSize="7" fontWeight="700"
          fill={c} fontFamily="monospace">
          {pct}
        </text>
      </svg>
      <span className="text-[8px] leading-tight" style={{ color: c }}>
        {credLabel(score)}
      </span>
    </div>
  );
}

/* ── Source Platform Badge ─────────────────────────────────────────────── */
function PlatformBadge({ platform, source }) {
  const cfg = {
    gdelt:         { label: "GDELT",     color: "#6366f1" },
    google_news:   { label: "GNews",     color: "#4285f4" },
    yahoo_finance: { label: "Yahoo",     color: "#7c3aed" },
    stocktwits:    { label: "STwits",    color: "#1da462" },
    reddit:        { label: "Reddit",    color: "#ff4500" },
    rss:           { label: "RSS",       color: "#f59e0b" },
    reuters:       { label: "Reuters",   color: "#f97316" },
    cnbc:          { label: "CNBC",      color: "#3b82f6" },
    social:        { label: "Social",    color: "#8b5cf6" },
  }[platform?.toLowerCase()] || { label: platform || "News", color: "#6b7280" };

  return (
    <span className="text-[9px] px-1.5 py-0.5 rounded font-mono font-bold tracking-wide flex-shrink-0"
      style={{ background: `${cfg.color}18`, color: cfg.color, border: `1px solid ${cfg.color}30` }}>
      {cfg.label}
    </span>
  );
}

/* ── Individual Post Card ──────────────────────────────────────────────── */
function PostCard({ post, rank, expanded, onToggle }) {
  const sentiment  = post.sentiment || {};
  const authority  = post.authority || {};
  const score      = sentiment.composite_score ?? 0;
  const cred       = authority.credibility_score ?? post.credibility_hint ?? 0.45;
  const platform   = post.platform || post.source?.split("/")?.[0] || "news";
  const ts         = post.published_at || post.timestamp || post.created_at;
  const url        = post.url || post.link;
  const isUlt      = post.ultimatum?.detected;
  const isBot      = post.bot_flag;

  const finbert    = sentiment.finbert_score;
  const vader      = sentiment.vader_score;
  const lexicon    = sentiment.lexicon_score;
  const label      = sentiment.label || (score > 0.1 ? "POSITIVE" : score < -0.1 ? "NEGATIVE" : "NEUTRAL");

  return (
    <div
      className="rounded-xl overflow-hidden transition-all duration-200"
      style={{
        background: scoreBg(score),
        border: `1px solid ${scoreBorder(score)}`,
      }}
    >
      {/* ── Header row ── */}
      <div className="flex items-start gap-3 px-4 py-3">
        {/* Rank */}
        <div className="flex-shrink-0 w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold text-gray-600"
          style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
          {rank}
        </div>

        {/* Text content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2 flex-wrap mb-1">
            {sentIcon(label)}
            <PlatformBadge platform={platform} source={post.source} />
            {isUlt && (
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-500/15 text-red-400 border border-red-500/25 font-mono font-bold">
                ⚠ ULTIMATUM
              </span>
            )}
            {isBot && (
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-400 border border-orange-500/25 font-mono font-bold flex items-center gap-1">
                <Bot className="w-2.5 h-2.5" /> BOT
              </span>
            )}
            <span className="ml-auto text-[9px] text-gray-600 flex-shrink-0">{relativeTime(ts)}</span>
          </div>

          <p className={`text-xs text-gray-300 leading-relaxed ${expanded ? "" : "line-clamp-2"}`}>
            {post.text}
          </p>

          {/* Source row & Aspects */}
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            <span className="text-[9px] text-gray-600 font-mono truncate max-w-[160px]">
              {authority.name || post.source || post.author}
            </span>
            {authority.entity_type && (
              <span className="text-[9px] text-blue-400/70">{authority.entity_type}</span>
            )}
            
            {/* Aspect Based Sentiment tokens */}
            {sentiment.absa && Object.entries(sentiment.absa).map(([key, val]) => {
                if (val === 0) return null;
                return (
                   <span key={key} className={`text-[8px] px-1 py-0.5 rounded border ${val > 0 ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : "bg-red-500/10 text-red-400 border-red-500/20"}`}>
                      {val > 0 ? "+" : ""}{val} {key}
                   </span>
                );
            })}

            {url && (
              <a href={url} target="_blank" rel="noreferrer"
                className="ml-auto text-[9px] text-blue-400/60 hover:text-blue-400 flex items-center gap-0.5 transition-colors">
                <ExternalLink className="w-2.5 h-2.5" />
                open
              </a>
            )}
          </div>
        </div>

        {/* Credibility ring */}
        <CredRing score={cred} />
      </div>

      {/* ── Score strip (always visible) ── */}
      <div className="flex items-center gap-3 px-4 pb-2.5">
        <div className="flex-1">
          <ScoreBar value={score} />
        </div>
        <span className="text-[10px] font-mono font-bold flex-shrink-0"
          style={{ color: scoreColor(score) }}>
          {score >= 0 ? "+" : ""}{score.toFixed(3)}
        </span>
        <button onClick={onToggle}
          className="text-[9px] text-gray-600 hover:text-gray-300 flex items-center gap-0.5 transition-colors flex-shrink-0">
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          {expanded ? "less" : "detail"}
        </button>
      </div>

      {/* ── Expanded: all sub-scores ── */}
      {expanded && (
        <div className="px-4 pb-4 border-t border-white/5 pt-3 animate-fade-in">
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
            {/* Sub-scores */}
            {finbert !== undefined && (
              <div>
                <p className="text-[9px] text-gray-600 mb-0.5">FinBERT</p>
                <ScoreBar value={finbert} />
              </div>
            )}
            {vader !== undefined && (
              <div>
                <p className="text-[9px] text-gray-600 mb-0.5">VADER</p>
                <ScoreBar value={vader} />
              </div>
            )}
            {lexicon !== undefined && (
              <div>
                <p className="text-[9px] text-gray-600 mb-0.5">Lexicon</p>
                <ScoreBar value={lexicon} />
              </div>
            )}
            {sentiment.ultimatum_score > 0 && (
              <div>
                <p className="text-[9px] text-gray-600 mb-0.5">Ultimatum</p>
                <ScoreBar value={sentiment.ultimatum_score} />
              </div>
            )}
          </div>

          {/* Meta tags */}
          <div className="flex flex-wrap gap-1.5 mt-3">
            {authority.credibility_score != null && (
              <span className="text-[9px] px-2 py-0.5 rounded-full border"
                style={{ color: credColor(cred), borderColor: `${credColor(cred)}30`, background: `${credColor(cred)}10` }}>
                Cred {Math.round(cred * 100)}%
              </span>
            )}
            {sentiment.risk_tier && (
              <span className="text-[9px] px-2 py-0.5 rounded-full border border-white/8 text-gray-400">
                Risk: {sentiment.risk_tier}
              </span>
            )}
            {post.entities?.countries?.length > 0 && (
              <span className="text-[9px] px-2 py-0.5 rounded-full border border-blue-400/20 text-blue-400/70 flex items-center gap-1">
                <Globe2 className="w-2.5 h-2.5" />
                {post.entities.countries.slice(0, 3).join(", ")}
              </span>
            )}
            {post.entities?.sectors?.length > 0 && (
              <span className="text-[9px] px-2 py-0.5 rounded-full border border-purple-400/20 text-purple-400/70">
                {post.entities.sectors.slice(0, 2).join(", ")}
              </span>
            )}
            {post.time_decay != null && (
              <span className="text-[9px] px-2 py-0.5 rounded-full border border-white/8 text-gray-500 font-mono">
                decay ×{post.time_decay?.toFixed(2)}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Main Component ──────────────────────────────────────────────────────── */
export default function PostsFeed({
  ticker,
  postsAnalyzed = 0,
  reasoning = [],
  anomalies = [],
  conflicts = [],
  attentionHighlights = [],  // from prediction.attention_highlights
  initialPosts = [],         // pre-scored posts if passed from Dashboard
}) {
  const [posts, setPosts]         = useState(initialPosts);
  const [loading, setLoading]     = useState(false);
  const [tab, setTab]             = useState("posts");
  const [expandedIdx, setExpandedIdx] = useState(null);
  const [filter, setFilter]       = useState("ALL");     // ALL | POSITIVE | NEGATIVE | NEUTRAL
  const [sortKey, setSortKey]     = useState("score");   // score | cred | time
  const [showCount, setShowCount] = useState(10);

  /* Fetch from /posts endpoint when no initialPosts */
  useEffect(() => {
    if (!ticker) return;
    if (initialPosts?.length > 0) return;  // already have them
    setLoading(true);
    fetchPosts(ticker, 30)
      .then((data) => setPosts(data.posts || data || []))
      .catch(() => setPosts([]))
      .finally(() => setLoading(false));
  }, [ticker]);

  /* Update when parent passes new initialPosts after prediction */
  useEffect(() => {
    if (initialPosts?.length > 0) setPosts(initialPosts);
  }, [initialPosts]);

  /* Filter + sort */
  const displayPosts = useMemo(() => {
    let p = [...posts];
    if (filter !== "ALL") {
      p = p.filter(post => {
        const s = post.sentiment?.composite_score ?? 0;
        if (filter === "POSITIVE") return s > 0.05;
        if (filter === "NEGATIVE") return s < -0.05;
        if (filter === "NEUTRAL")  return s >= -0.05 && s <= 0.05;
        return true;
      });
    }
    p.sort((a, b) => {
      if (sortKey === "score") {
        return Math.abs(b.sentiment?.composite_score ?? 0) - Math.abs(a.sentiment?.composite_score ?? 0);
      }
      if (sortKey === "cred") {
        const ca = a.authority?.credibility_score ?? a.credibility_hint ?? 0;
        const cb = b.authority?.credibility_score ?? b.credibility_hint ?? 0;
        return cb - ca;
      }
      if (sortKey === "time") {
        const ta = new Date(a.published_at || a.timestamp || 0);
        const tb = new Date(b.published_at || b.timestamp || 0);
        return tb - ta;
      }
      return 0;
    });
    return p;
  }, [posts, filter, sortKey]);

  /* Stat aggregates */
  const bullCount  = posts.filter(p => (p.sentiment?.composite_score ?? 0) >  0.05).length;
  const bearCount  = posts.filter(p => (p.sentiment?.composite_score ?? 0) < -0.05).length;
  const neutCount  = posts.length - bullCount - bearCount;
  const avgScore   = posts.length
    ? posts.reduce((a, p) => a + (p.sentiment?.composite_score ?? 0), 0) / posts.length
    : 0;
  const avgCred    = posts.length
    ? posts.reduce((a, p) => a + (p.authority?.credibility_score ?? p.credibility_hint ?? 0.45), 0) / posts.length
    : 0;

  const TABS = [
    { id: "posts",     label: "Authority Posts", count: posts.length },
    { id: "reasoning", label: "AI Reasoning",    count: reasoning.length },
    { id: "alerts",    label: "Alerts",           count: anomalies.length + conflicts.length },
  ];

  return (
    <div className="card flex flex-col">
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-blue-400" />
          <h3 className="font-semibold text-white">Signal Intelligence</h3>
        </div>
        {postsAnalyzed > 0 && (
          <span className="badge badge-neutral text-[10px]">{postsAnalyzed} analyzed</span>
        )}
      </div>

      {/* ── Aggregate score strip ── */}
      {posts.length > 0 && (
        <div className="grid grid-cols-4 divide-x divide-white/5 border-b border-white/5">
          {[
            { label: "Avg Score", value: (avgScore >= 0 ? "+" : "") + avgScore.toFixed(3), color: scoreColor(avgScore) },
            { label: "Bullish",   value: bullCount, color: "#34d399" },
            { label: "Bearish",   value: bearCount, color: "#f87171" },
            { label: "Avg Cred",  value: `${Math.round(avgCred * 100)}%`, color: credColor(avgCred) },
          ].map(s => (
            <div key={s.label} className="flex flex-col items-center py-2.5 px-2">
              <p className="text-[9px] text-gray-600 uppercase tracking-wider">{s.label}</p>
              <p className="text-sm font-bold font-mono mt-0.5" style={{ color: s.color }}>{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="flex gap-0.5 px-4 pt-3 pb-0">
        {TABS.map(t => (
          <button key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-t-lg transition-all ${
              tab === t.id
                ? "bg-white/[0.06] text-white border border-b-0 border-white/10"
                : "text-gray-500 hover:text-gray-300"
            }`}>
            {t.label}
            {t.count > 0 && (
              <span className={`ml-1.5 text-[9px] px-1.5 py-0.5 rounded-full ${
                tab === t.id ? "bg-blue-500/20 text-blue-400" : "bg-white/5 text-gray-600"
              }`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── Tab body ── */}
      <div className="flex-1 px-4 pb-4 pt-2">

        {/* ── POSTS TAB ── */}
        {tab === "posts" && (
          <div className="space-y-3">
            {/* Filter + Sort bar */}
            {posts.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex gap-0.5">
                  {["ALL", "POSITIVE", "NEGATIVE", "NEUTRAL"].map(f => (
                    <button key={f}
                      onClick={() => setFilter(f)}
                      className={`text-[9px] px-2 py-1 rounded font-semibold transition-all ${
                        filter === f
                          ? f === "POSITIVE" ? "bg-emerald-500/20 text-emerald-400"
                          : f === "NEGATIVE" ? "bg-red-500/20 text-red-400"
                          : f === "NEUTRAL"  ? "bg-amber-500/20 text-amber-400"
                          : "bg-blue-500/20 text-blue-400"
                          : "text-gray-600 hover:text-gray-400"
                      }`}>
                      {f === "ALL" ? `All ${posts.length}` :
                       f === "POSITIVE" ? `▲ ${bullCount}` :
                       f === "NEGATIVE" ? `▼ ${bearCount}` :
                       `— ${neutCount}`}
                    </button>
                  ))}
                </div>
                <div className="ml-auto flex items-center gap-1 text-[9px] text-gray-600">
                  <Filter className="w-2.5 h-2.5" />
                  {["score", "cred", "time"].map(k => (
                    <button key={k}
                      onClick={() => setSortKey(k)}
                      className={`px-2 py-0.5 rounded transition-colors ${
                        sortKey === k ? "text-blue-400" : "hover:text-gray-300"
                      }`}>
                      {k === "score" ? "Impact" : k === "cred" ? "Credibility" : "Recent"}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Post cards */}
            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="h-20 rounded-xl animate-pulse"
                    style={{ background: "rgba(255,255,255,0.03)" }} />
                ))}
              </div>
            ) : displayPosts.length > 0 ? (
              <>
                <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                  {displayPosts.slice(0, showCount).map((post, i) => (
                    <PostCard
                      key={i}
                      post={post}
                      rank={i + 1}
                      expanded={expandedIdx === i}
                      onToggle={() => setExpandedIdx(expandedIdx === i ? null : i)}
                    />
                  ))}
                </div>
                {displayPosts.length > showCount && (
                  <button
                    onClick={() => setShowCount(c => c + 10)}
                    className="w-full text-xs text-gray-500 hover:text-gray-300 py-2 rounded-xl border border-white/5 hover:border-white/10 transition-all">
                    Show {Math.min(10, displayPosts.length - showCount)} more
                    ({displayPosts.length - showCount} remaining)
                  </button>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <MessageSquare className="w-8 h-8 text-gray-700 mb-2" />
                <p className="text-xs text-gray-600">No posts match the current filter</p>
              </div>
            )}
          </div>
        )}

        {/* ── REASONING TAB ── */}
        {tab === "reasoning" && (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {reasoning.length > 0 ? reasoning.map((r, i) => (
              <div key={i}
                className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl animate-fade-in"
                style={{
                  background: "rgba(255,255,255,0.02)",
                  border: "1px solid rgba(255,255,255,0.05)",
                  animationDelay: `${i * 0.04}s`,
                }}>
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-gray-400 leading-relaxed">{r}</p>
              </div>
            )) : (
              <p className="text-xs text-gray-600 text-center py-10">No reasoning data — run a prediction first</p>
            )}
          </div>
        )}

        {/* ── ALERTS TAB ── */}
        {tab === "alerts" && (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {conflicts.map((c, i) => (
              <div key={`c${i}`}
                className="flex items-start gap-2.5 px-3 py-3 rounded-xl"
                style={{ background: "rgba(245,158,11,0.05)", border: "1px solid rgba(245,158,11,0.18)" }}>
                <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-amber-400">Signal Conflict — {c.timeframe}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{c.detail}</p>
                </div>
              </div>
            ))}
            {anomalies.map((a, i) => (
              <div key={`a${i}`}
                className="flex items-start gap-2.5 px-3 py-3 rounded-xl"
                style={{ background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.18)" }}>
                <AlertOctagon className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-red-400">High-Impact Anomaly</p>
                  <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{a.text}</p>
                  <p className="text-[9px] text-red-400/50 mt-1 font-mono">
                    {a.engagement_ratio?.toFixed(1)}× avg engagement
                  </p>
                </div>
              </div>
            ))}
            {conflicts.length === 0 && anomalies.length === 0 && (
              <div className="flex items-center gap-2.5 px-3 py-3 rounded-xl"
                style={{ background: "rgba(52,211,153,0.05)", border: "1px solid rgba(52,211,153,0.18)" }}>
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
