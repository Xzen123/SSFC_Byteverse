import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { Search, TrendingUp, Loader2, X, Star, Zap } from "lucide-react";

const ML_URL = import.meta.env.VITE_ML_URL || "http://localhost:8000";

/* ─────────────────────────────────────────────────────────────────────────────
   Local fallback list (instant, no network) — shown until API responds
   ───────────────────────────────────────────────────────────────────────────── */
const LOCAL_STOCKS = [
  { t:"AAPL",n:"Apple Inc.",                  s:"Technology",       e:"NASDAQ"},
  { t:"MSFT",n:"Microsoft Corporation",       s:"Technology",       e:"NASDAQ"},
  { t:"GOOGL",n:"Alphabet Inc. Class A",      s:"Technology",       e:"NASDAQ"},
  { t:"AMZN",n:"Amazon.com Inc.",             s:"Consumer Cyclical", e:"NASDAQ"},
  { t:"META",n:"Meta Platforms Inc.",         s:"Technology",       e:"NASDAQ"},
  { t:"NVDA",n:"NVIDIA Corporation",          s:"Technology",       e:"NASDAQ"},
  { t:"TSLA",n:"Tesla Inc.",                  s:"Automotive",       e:"NASDAQ"},
  { t:"JPM", n:"JPMorgan Chase & Co.",        s:"Financials",       e:"NYSE"},
  { t:"BAC", n:"Bank of America Corp.",       s:"Financials",       e:"NYSE"},
  { t:"GS",  n:"Goldman Sachs Group",         s:"Financials",       e:"NYSE"},
  { t:"V",   n:"Visa Inc.",                   s:"Financials",       e:"NYSE"},
  { t:"MA",  n:"Mastercard Inc.",             s:"Financials",       e:"NYSE"},
  { t:"UNH", n:"UnitedHealth Group",          s:"Healthcare",       e:"NYSE"},
  { t:"JNJ", n:"Johnson & Johnson",           s:"Healthcare",       e:"NYSE"},
  { t:"LLY", n:"Eli Lilly and Company",       s:"Healthcare",       e:"NYSE"},
  { t:"PFE", n:"Pfizer Inc.",                 s:"Healthcare",       e:"NYSE"},
  { t:"WMT", n:"Walmart Inc.",                s:"Consumer Staples", e:"NYSE"},
  { t:"COST",n:"Costco Wholesale",            s:"Consumer Staples", e:"NASDAQ"},
  { t:"KO",  n:"Coca-Cola Company",           s:"Consumer Staples", e:"NYSE"},
  { t:"XOM", n:"Exxon Mobil Corporation",     s:"Energy",           e:"NYSE"},
  { t:"CVX", n:"Chevron Corporation",         s:"Energy",           e:"NYSE"},
  { t:"AMD", n:"Advanced Micro Devices",      s:"Technology",       e:"NASDAQ"},
  { t:"INTC",n:"Intel Corporation",           s:"Technology",       e:"NASDAQ"},
  { t:"QCOM",n:"Qualcomm Incorporated",       s:"Technology",       e:"NASDAQ"},
  { t:"CRM", n:"Salesforce Inc.",             s:"Technology",       e:"NYSE"},
  { t:"ADBE",n:"Adobe Inc.",                  s:"Technology",       e:"NASDAQ"},
  { t:"NFLX",n:"Netflix Inc.",                s:"Communication",    e:"NASDAQ"},
  { t:"DIS", n:"Walt Disney Company",         s:"Communication",    e:"NYSE"},
  { t:"PLTR",n:"Palantir Technologies",       s:"Technology",       e:"NYSE"},
  { t:"COIN",n:"Coinbase Global",             s:"Financials",       e:"NASDAQ"},
  { t:"CRWD",n:"CrowdStrike Holdings",        s:"Technology",       e:"NASDAQ"},
  { t:"PANW",n:"Palo Alto Networks",          s:"Technology",       e:"NASDAQ"},
  { t:"SNOW",n:"Snowflake Inc.",              s:"Technology",       e:"NYSE"},
  { t:"NET", n:"Cloudflare Inc.",             s:"Technology",       e:"NYSE"},
  { t:"UBER",n:"Uber Technologies",           s:"Technology",       e:"NYSE"},
  { t:"DDOG",n:"Datadog Inc.",                s:"Technology",       e:"NASDAQ"},
  { t:"SPY", n:"SPDR S&P 500 ETF",            s:"ETF",              e:"NYSE"},
  { t:"QQQ", n:"Invesco QQQ Trust",           s:"ETF",              e:"NASDAQ"},
  { t:"GLD", n:"SPDR Gold Shares ETF",        s:"ETF",              e:"NYSE"},
  { t:"BA",  n:"Boeing Company",              s:"Industrials",      e:"NYSE"},
  { t:"LMT", n:"Lockheed Martin",             s:"Industrials",      e:"NYSE"},
  { t:"RTX", n:"RTX Corporation",             s:"Industrials",      e:"NYSE"},
  { t:"RIVN",n:"Rivian Automotive",           s:"Automotive",       e:"NASDAQ"},
  { t:"MSTR",n:"MicroStrategy Inc.",          s:"Technology",       e:"NASDAQ"},
  { t:"TSM", n:"Taiwan Semiconductor (ADR)",  s:"Technology",       e:"NYSE"},
  { t:"INFY",n:"Infosys Ltd. (ADR)",          s:"Technology",       e:"NYSE"},
  { t:"HDB", n:"HDFC Bank Ltd. (ADR)",        s:"Financials",       e:"NYSE"},
  // ── Indian NSE Stocks (Nifty 50 + Large caps) ─────────────────────────────
  { t:"RELIANCE.NS", n:"Reliance Industries Ltd",           s:"Energy",           e:"🇮🇳 NSE"},
  { t:"TCS.NS",      n:"Tata Consultancy Services",         s:"IT Services",      e:"🇮🇳 NSE"},
  { t:"HDFCBANK.NS", n:"HDFC Bank Ltd",                     s:"Banking",          e:"🇮🇳 NSE"},
  { t:"ICICIBANK.NS",n:"ICICI Bank Ltd",                    s:"Banking",          e:"🇮🇳 NSE"},
  { t:"INFY.NS",     n:"Infosys Ltd",                       s:"IT Services",      e:"🇮🇳 NSE"},
  { t:"HINDUNILVR.NS",n:"Hindustan Unilever Ltd",           s:"FMCG",             e:"🇮🇳 NSE"},
  { t:"ITC.NS",      n:"ITC Ltd",                           s:"FMCG",             e:"🇮🇳 NSE"},
  { t:"SBIN.NS",     n:"State Bank of India",               s:"Banking",          e:"🇮🇳 NSE"},
  { t:"BHARTIARTL.NS",n:"Bharti Airtel Ltd",                s:"Telecom",          e:"🇮🇳 NSE"},
  { t:"WIPRO.NS",    n:"Wipro Ltd",                         s:"IT Services",      e:"🇮🇳 NSE"},
  { t:"KOTAKBANK.NS",n:"Kotak Mahindra Bank Ltd",           s:"Banking",          e:"🇮🇳 NSE"},
  { t:"AXISBANK.NS", n:"Axis Bank Ltd",                     s:"Banking",          e:"🇮🇳 NSE"},
  { t:"LT.NS",       n:"Larsen & Toubro Ltd",               s:"Infrastructure",   e:"🇮🇳 NSE"},
  { t:"BAJFINANCE.NS",n:"Bajaj Finance Ltd",                s:"NBFC",             e:"🇮🇳 NSE"},
  { t:"HCLTECH.NS",  n:"HCL Technologies Ltd",              s:"IT Services",      e:"🇮🇳 NSE"},
  { t:"MARUTI.NS",   n:"Maruti Suzuki India Ltd",           s:"Automotive",       e:"🇮🇳 NSE"},
  { t:"TATAMOTORS.NS",n:"Tata Motors Ltd",                  s:"Automotive",       e:"🇮🇳 NSE"},
  { t:"SUNPHARMA.NS",n:"Sun Pharmaceutical Industries",     s:"Pharma",           e:"🇮🇳 NSE"},
  { t:"TITAN.NS",    n:"Titan Company Ltd",                 s:"Consumer",         e:"🇮🇳 NSE"},
  { t:"ASIANPAINT.NS",n:"Asian Paints Ltd",                 s:"Consumer",         e:"🇮🇳 NSE"},
  { t:"NESTLEIND.NS",n:"Nestle India Ltd",                  s:"FMCG",             e:"🇮🇳 NSE"},
  { t:"POWERGRID.NS",n:"Power Grid Corporation of India",   s:"Power & Utilities", e:"🇮🇳 NSE"},
  { t:"NTPC.NS",     n:"NTPC Ltd",                          s:"Power & Utilities", e:"🇮🇳 NSE"},
  { t:"ONGC.NS",     n:"Oil and Natural Gas Corporation",   s:"Energy",           e:"🇮🇳 NSE"},
  { t:"COALINDIA.NS",n:"Coal India Ltd",                    s:"Mining",           e:"🇮🇳 NSE"},
  { t:"ADANIENT.NS", n:"Adani Enterprises Ltd",             s:"Conglomerate",     e:"🇮🇳 NSE"},
  { t:"ADANIPORTS.NS",n:"Adani Ports & SEZ Ltd",            s:"Infrastructure",   e:"🇮🇳 NSE"},
  { t:"ULTRACEMCO.NS",n:"UltraTech Cement Ltd",             s:"Materials",        e:"🇮🇳 NSE"},
  { t:"GRASIM.NS",   n:"Grasim Industries Ltd",             s:"Materials",        e:"🇮🇳 NSE"},
  { t:"M&M.NS",      n:"Mahindra & Mahindra Ltd",           s:"Automotive",       e:"🇮🇳 NSE"},
  { t:"TECHM.NS",    n:"Tech Mahindra Ltd",                 s:"IT Services",      e:"🇮🇳 NSE"},
  { t:"BAJAJFINSV.NS",n:"Bajaj Finserv Ltd",                s:"NBFC",             e:"🇮🇳 NSE"},
  { t:"EICHERMOT.NS",n:"Eicher Motors Ltd",                 s:"Automotive",       e:"🇮🇳 NSE"},
  { t:"CIPLA.NS",    n:"Cipla Ltd",                         s:"Pharma",           e:"🇮🇳 NSE"},
  { t:"DRREDDY.NS",  n:"Dr. Reddy's Laboratories Ltd",      s:"Pharma",           e:"🇮🇳 NSE"},
  { t:"DIVISLAB.NS", n:"Divi's Laboratories Ltd",           s:"Pharma",           e:"🇮🇳 NSE"},
  { t:"HINDALCO.NS", n:"Hindalco Industries Ltd",           s:"Materials",        e:"🇮🇳 NSE"},
  { t:"JSWSTEEL.NS", n:"JSW Steel Ltd",                     s:"Materials",        e:"🇮🇳 NSE"},
  { t:"TATASTEEL.NS",n:"Tata Steel Ltd",                    s:"Materials",        e:"🇮🇳 NSE"},
  { t:"BPCL.NS",     n:"Bharat Petroleum Corporation",      s:"Energy",           e:"🇮🇳 NSE"},
  { t:"HEROMOTOCO.NS",n:"Hero MotoCorp Ltd",                s:"Automotive",       e:"🇮🇳 NSE"},
  { t:"APOLLOHOSP.NS",n:"Apollo Hospitals Enterprise",      s:"Healthcare",       e:"🇮🇳 NSE"},
  { t:"BRITANNIA.NS",n:"Britannia Industries Ltd",          s:"FMCG",             e:"🇮🇳 NSE"},
  { t:"PIDILITIND.NS",n:"Pidilite Industries Ltd",          s:"Materials",        e:"🇮🇳 NSE"},
  { t:"DMART.NS",    n:"Avenue Supermarts Ltd (DMart)",     s:"Retail",           e:"🇮🇳 NSE"},
  { t:"TATACONSUM.NS",n:"Tata Consumer Products Ltd",       s:"FMCG",             e:"🇮🇳 NSE"},
  { t:"GODREJCP.NS", n:"Godrej Consumer Products",          s:"FMCG",             e:"🇮🇳 NSE"},
  { t:"BANKBARODA.NS",n:"Bank of Baroda",                   s:"Banking",          e:"🇮🇳 NSE"},
  { t:"CANBK.NS",    n:"Canara Bank",                       s:"Banking",          e:"🇮🇳 NSE"},
  { t:"INDUSINDBK.NS",n:"IndusInd Bank Ltd",                s:"Banking",          e:"🇮🇳 NSE"},
  { t:"ZOMATO.NS",   n:"Zomato Ltd",                        s:"Consumer Tech",    e:"🇮🇳 NSE"},
  { t:"NYKAA.NS",    n:"FSN E-Commerce (Nykaa)",            s:"Consumer Tech",    e:"🇮🇳 NSE"},
  { t:"PAYTM.NS",    n:"One 97 Communications (Paytm)",     s:"Fintech",          e:"🇮🇳 NSE"},
  { t:"POLICYBZR.NS",n:"PB Fintech Ltd (Policybazaar)",     s:"Fintech",          e:"🇮🇳 NSE"},
  { t:"IRFC.NS",     n:"Indian Railway Finance Corporation", s:"PSU Finance",     e:"🇮🇳 NSE"},
  { t:"HAL.NS",      n:"Hindustan Aeronautics Ltd",         s:"Defence",          e:"🇮🇳 NSE"},
  { t:"BEL.NS",      n:"Bharat Electronics Ltd",            s:"Defence",          e:"🇮🇳 NSE"},
  { t:"MFSL.NS",     n:"Max Financial Services Ltd",        s:"Insurance",        e:"🇮🇳 NSE"},
  { t:"ICICIGI.NS",  n:"ICICI Lombard General Insurance",   s:"Insurance",        e:"🇮🇳 NSE"},
  { t:"HDFCLIFE.NS", n:"HDFC Life Insurance Company",       s:"Insurance",        e:"🇮🇳 NSE"},
  { t:"SBILIFE.NS",  n:"SBI Life Insurance Company",        s:"Insurance",        e:"🇮🇳 NSE"},
  { t:"NIFTYBEES.NS",n:"Nippon India ETF Nifty BeES",       s:"ETF",              e:"🇮🇳 NSE"},
  { t:"GOLDBEES.NS", n:"Nippon India ETF Gold BeES",        s:"ETF",              e:"🇮🇳 NSE"},
];

/* Sector → color */
const SCOL = {
  "Technology":        { bg:"rgba(59,130,246,0.12)",  text:"#60a5fa", border:"rgba(59,130,246,0.28)" },
  "Financials":        { bg:"rgba(52,211,153,0.10)",  text:"#34d399", border:"rgba(52,211,153,0.25)" },
  "Healthcare":        { bg:"rgba(167,139,250,0.12)", text:"#a78bfa", border:"rgba(167,139,250,0.28)" },
  "Consumer Staples":  { bg:"rgba(251,191,36,0.10)",  text:"#fbbf24", border:"rgba(251,191,36,0.25)" },
  "Consumer Cyclical": { bg:"rgba(245,158,11,0.10)",  text:"#f59e0b", border:"rgba(245,158,11,0.25)" },
  "Energy":            { bg:"rgba(249,115,22,0.12)",  text:"#fb923c", border:"rgba(249,115,22,0.25)" },
  "Industrials":       { bg:"rgba(148,163,184,0.10)", text:"#94a3b8", border:"rgba(148,163,184,0.25)" },
  "Communication":     { bg:"rgba(244,63,94,0.10)",   text:"#fb7185", border:"rgba(244,63,94,0.25)" },
  "Automotive":        { bg:"rgba(34,211,238,0.10)",  text:"#22d3ee", border:"rgba(34,211,238,0.25)" },
  "Real Estate":       { bg:"rgba(74,222,128,0.10)",  text:"#4ade80", border:"rgba(74,222,128,0.25)" },
  "ETF":               { bg:"rgba(129,140,248,0.10)", text:"#818cf8", border:"rgba(129,140,248,0.25)" },
  "Crypto":            { bg:"rgba(251,191,36,0.12)",  text:"#fcd34d", border:"rgba(251,191,36,0.30)" },
  "Index":             { bg:"rgba(99,102,241,0.10)",  text:"#818cf8", border:"rgba(99,102,241,0.25)" },
  // Indian sectors
  "Banking":           { bg:"rgba(20,184,166,0.12)",  text:"#2dd4bf", border:"rgba(20,184,166,0.28)" },
  "IT Services":       { bg:"rgba(59,130,246,0.12)",  text:"#60a5fa", border:"rgba(59,130,246,0.28)" },
  "FMCG":              { bg:"rgba(251,191,36,0.10)",  text:"#fbbf24", border:"rgba(251,191,36,0.25)" },
  "Pharma":            { bg:"rgba(167,139,250,0.12)", text:"#a78bfa", border:"rgba(167,139,250,0.28)" },
  "Telecom":           { bg:"rgba(34,211,238,0.10)",  text:"#22d3ee", border:"rgba(34,211,238,0.25)" },
  "Infrastructure":    { bg:"rgba(148,163,184,0.10)", text:"#94a3b8", border:"rgba(148,163,184,0.25)" },
  "NBFC":              { bg:"rgba(52,211,153,0.10)",  text:"#34d399", border:"rgba(52,211,153,0.25)" },
  "Power & Utilities": { bg:"rgba(250,204,21,0.10)",  text:"#facc15", border:"rgba(250,204,21,0.25)" },
  "Mining":            { bg:"rgba(120,113,108,0.12)", text:"#a8a29e", border:"rgba(120,113,108,0.25)" },
  "Conglomerate":      { bg:"rgba(168,85,247,0.10)",  text:"#c084fc", border:"rgba(168,85,247,0.25)" },
  "Materials":         { bg:"rgba(234,179,8,0.10)",   text:"#eab308", border:"rgba(234,179,8,0.25)" },
  "Defence":           { bg:"rgba(239,68,68,0.10)",   text:"#f87171", border:"rgba(239,68,68,0.25)" },
  "Consumer Tech":     { bg:"rgba(236,72,153,0.10)",  text:"#f472b6", border:"rgba(236,72,153,0.25)" },
  "Fintech":           { bg:"rgba(132,204,22,0.12)",  text:"#a3e635", border:"rgba(132,204,22,0.28)" },
  "PSU Finance":       { bg:"rgba(20,184,166,0.10)",  text:"#2dd4bf", border:"rgba(20,184,166,0.25)" },
  "Insurance":         { bg:"rgba(99,102,241,0.10)",  text:"#818cf8", border:"rgba(99,102,241,0.25)" },
  "Retail":            { bg:"rgba(251,146,60,0.10)",  text:"#fb923c", border:"rgba(251,146,60,0.25)" },
  "Consumer":          { bg:"rgba(245,158,11,0.10)",  text:"#f59e0b", border:"rgba(245,158,11,0.25)" },
};

function sc(sector) {
  return SCOL[sector] || { bg:"rgba(107,114,128,0.10)", text:"#6b7280", border:"rgba(107,114,128,0.20)" };
}

/* Quick local fuzzy match for instant results before API */
function localMatch(q) {
  const ql = q.toLowerCase();
  return LOCAL_STOCKS
    .map(s => {
      const tl = s.t.toLowerCase(), nl = s.n.toLowerCase();
      let score = 0;
      if (tl === ql)                          score = 100;
      else if (tl.startsWith(ql))             score = 90;
      else if (nl.startsWith(ql))             score = 70;
      else if (nl.split(/\s+/).some(w => w.startsWith(ql))) score = 55;
      else if (tl.includes(ql))               score = 50;
      else if (nl.includes(ql))               score = 35;
      return { ticker: s.t, name: s.n, sector: s.s, exchange: s.e, type: "Stock", _score: score };
    })
    .filter(s => s._score > 0)
    .sort((a, b) => b._score - a._score)
    .slice(0, 8);
}

const POPULAR_US     = ["AAPL","TSLA","NVDA","MSFT","META","AMZN","PLTR","COIN"];
const POPULAR_INDIA  = ["RELIANCE.NS","TCS.NS","HDFCBANK.NS","INFY.NS","SBIN.NS","ZOMATO.NS","ADANIENT.NS","HAL.NS"];
const POPULAR = [...POPULAR_US, ...POPULAR_INDIA];

/* Highlight matching substring */
function Highlight({ text, query }) {
  if (!query) return <>{text}</>;
  const ql = query.toLowerCase();
  const tl = text.toLowerCase();
  const idx = tl.indexOf(ql);
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <span style={{ color: "#93c5fd", textDecoration: "underline", fontWeight: 700 }}>
        {text.slice(idx, idx + ql.length)}
      </span>
      {text.slice(idx + ql.length)}
    </>
  );
}

export default function SearchBar({ onSearch, loading }) {
  const [value,   setValue]   = useState("");
  const [open,    setOpen]    = useState(false);
  const [cursor,  setCursor]  = useState(-1);
  const [results, setResults] = useState([]);  // live API results
  const [fetching, setFetching] = useState(false);

  const inputRef    = useRef(null);
  const dropdownRef = useRef(null);
  const debounceRef = useRef(null);

  /* Instant local suggestions (no latency) */
  const localResults = useMemo(() =>
    value.trim().length > 0 ? localMatch(value.trim()) : [],
  [value]);

  /* Merge: prefer API results if available, otherwise local */
  const suggestions = results.length > 0 ? results : localResults;

  /* Fetch from backend with 300ms debounce */
  const fetchSuggestions = useCallback(async (q) => {
    if (!q || q.length < 1) { setResults([]); setFetching(false); return; }
    setFetching(true);
    try {
      const res = await fetch(`${ML_URL}/search?q=${encodeURIComponent(q)}&limit=10`);
      if (!res.ok) throw new Error("search failed");
      const json = await res.json();
      setResults(json.results || []);
    } catch {
      setResults([]);   // fall through to local
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    const q = value.trim();
    if (!q) { setResults([]); setFetching(false); return; }
    // Show local instantly, then start API debounce
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(q), 300);
    return () => clearTimeout(debounceRef.current);
  }, [value, fetchSuggestions]);

  /* Close on outside click */
  useEffect(() => {
    const h = (e) => {
      if (!dropdownRef.current?.contains(e.target) && e.target !== inputRef.current) {
        setOpen(false); setCursor(-1);
      }
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const submit = (ticker) => {
    const t = (ticker || value).trim().toUpperCase();
    if (!t || loading) return;
    setValue(t);
    setOpen(false);
    setCursor(-1);
    setResults([]);
    onSearch(t);
    inputRef.current?.blur();
  };

  const handleChange = (e) => {
    const v = e.target.value.toUpperCase();
    setValue(v);
    setCursor(-1);
    setOpen(v.trim().length > 0);
  };

  const handleKeyDown = (e) => {
    if (!open || suggestions.length === 0) {
      if (e.key === "Enter") submit();
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setCursor(c => Math.min(c + 1, suggestions.length - 1)); }
    if (e.key === "ArrowUp")   { e.preventDefault(); setCursor(c => Math.max(c - 1, -1)); }
    if (e.key === "Enter")     { e.preventDefault(); cursor >= 0 ? submit(suggestions[cursor].ticker) : submit(); }
    if (e.key === "Escape")    { setOpen(false); setCursor(-1); }
    if (e.key === "Tab" && cursor >= 0) { e.preventDefault(); setValue(suggestions[cursor].ticker); setCursor(-1); }
  };

  const clear = () => { setValue(""); setOpen(false); setCursor(-1); setResults([]); inputRef.current?.focus(); };
  const isOpen = open && value.trim().length > 0;

  return (
    <div className="w-full max-w-2xl mx-auto">

      {/* ── Input wrapper ── */}
      <div className="relative">
        <div className="relative flex items-center rounded-2xl transition-all duration-300"
          style={{
            background: "rgba(6,11,30,0.95)",
            border:     isOpen ? "1px solid rgba(59,130,246,0.55)" : "1px solid rgba(59,130,246,0.18)",
            boxShadow:  isOpen ? "0 0 40px rgba(59,130,246,0.18)" : "none",
          }}>

          {/* Search icon / spinner */}
          <div className="pl-5 flex-shrink-0">
            {fetching
              ? <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
              : <Search className="w-4 h-4 text-gray-500" />
            }
          </div>

          <input
            ref={inputRef}
            id="stock-search"
            type="text"
            value={value}
            onChange={handleChange}
            onFocus={() => { if (value.trim()) setOpen(true); }}
            onKeyDown={handleKeyDown}
            placeholder="Search any stock, ETF, crypto by name or ticker..."
            disabled={loading}
            maxLength={15}
            autoComplete="off"
            spellCheck={false}
            className="flex-1 bg-transparent text-white placeholder-gray-600 px-4 py-4 text-base font-mono outline-none"
          />

          {value && !loading && (
            <button onClick={clear}
              className="p-1.5 mr-1 text-gray-600 hover:text-gray-300 rounded-lg transition-colors flex-shrink-0">
              <X className="w-4 h-4" />
            </button>
          )}

          <button id="search-submit" type="button"
            onClick={() => submit()}
            disabled={loading || !value.trim()}
            className="m-2 btn-primary flex items-center gap-2 text-sm flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none">
            {loading
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Analyzing...</>
              : <><TrendingUp className="w-4 h-4" /> Predict</>
            }
          </button>
        </div>

        {/* ── Dropdown ── */}
        {isOpen && (
          <div ref={dropdownRef}
            className="absolute top-full left-0 right-0 z-50 mt-2 rounded-2xl overflow-hidden"
            style={{
              background:    "rgba(4,8,22,0.98)",
              border:        "1px solid rgba(59,130,246,0.18)",
              boxShadow:     "0 24px 64px rgba(0,0,0,0.7), 0 0 0 1px rgba(59,130,246,0.06)",
              backdropFilter:"blur(24px)",
            }}>

            {/* Header bar */}
            <div className="px-4 py-2 border-b border-white/5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {fetching
                  ? <span className="text-[10px] text-blue-400 flex items-center gap-1">
                      <Loader2 className="w-2.5 h-2.5 animate-spin" /> Searching all markets...
                    </span>
                  : <span className="text-[10px] text-gray-600">
                      {suggestions.length > 0
                        ? `${suggestions.length} result${suggestions.length !== 1 ? "s" : ""}${results.length > 0 ? " · Live" : " · Local"}`
                        : "No results — try different query"
                      }
                    </span>
                }
              </div>
              <span className="text-[9px] text-gray-700">↑↓ · ↵ select · Tab fill · Esc close</span>
            </div>

            {/* Suggestion rows */}
            {suggestions.length > 0 && suggestions.map((s, i) => {
              const style = sc(s.sector);
              const hi    = i === cursor;
              return (
                <div key={`${s.ticker}-${i}`}
                  onMouseDown={(e) => { e.preventDefault(); submit(s.ticker); }}
                  onMouseEnter={() => setCursor(i)}
                  className="flex items-center gap-3 px-4 py-3 cursor-pointer transition-all border-b border-white/[0.03] last:border-0"
                  style={{
                    background:  hi ? "rgba(59,130,246,0.09)" : "transparent",
                    borderLeft:  hi ? "2px solid rgba(59,130,246,0.65)" : "2px solid transparent",
                  }}>

                  {/* Ticker */}
                  <span className="font-black font-mono text-sm w-16 flex-shrink-0 tracking-wide"
                    style={{ color: hi ? "#60a5fa" : "#e2e8f0" }}>
                    <Highlight text={s.ticker} query={value} />
                  </span>

                  {/* Name */}
                  <span className="flex-1 text-xs text-gray-400 truncate min-w-0">
                    <Highlight text={s.name} query={value} />
                  </span>

                  {/* Type badge (Stock / ETF / Crypto…) */}
                  {s.type && s.type !== "Stock" && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded font-mono flex-shrink-0"
                      style={{ ...sc(s.type), background: "rgba(107,114,128,0.12)", color: "#94a3b8", border: "1px solid rgba(107,114,128,0.20)" }}>
                      {s.type}
                    </span>
                  )}

                  {/* Sector */}
                  <span className="text-[9px] px-2 py-0.5 rounded-full flex-shrink-0 font-medium hidden sm:block"
                    style={{ background: style.bg, color: style.text, border: `1px solid ${style.border}` }}>
                    {s.sector || s.type}
                  </span>

                  {/* Exchange */}
                  <span className="text-[9px] text-gray-700 font-mono flex-shrink-0 w-14 text-right hidden md:block">
                    {s.exchange}
                  </span>
                </div>
              );
            })}

            {/* No results state */}
            {suggestions.length === 0 && !fetching && (
              <div className="px-4 py-6 text-center">
                <p className="text-xs text-gray-600">No matches for "<span className="text-gray-400">{value}</span>"</p>
                <p className="text-[10px] text-gray-700 mt-1">Try a different name or ticker abbreviation</p>
              </div>
            )}

            {/* "Search anyway" footer */}
            <div className="px-4 py-2.5 border-t border-white/5 flex items-center justify-between">
              <span className="text-[10px] text-gray-700">Not finding it?</span>
              <button
                onMouseDown={(e) => { e.preventDefault(); submit(); }}
                className="text-[10px] px-2.5 py-1 rounded-lg text-blue-400 hover:text-blue-300 transition-colors"
                style={{ background: "rgba(59,130,246,0.08)", border: "1px solid rgba(59,130,246,0.20)" }}>
                Search "<span className="font-mono">{value}</span>" anyway ↵
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Popular quick-picks ── */}
      <div className="mt-4 space-y-2">
        {/* US row */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] text-gray-700 self-center flex items-center gap-1 mr-1">
            <Star className="w-2.5 h-2.5" /> 🇺🇸 US:
          </span>
          {POPULAR_US.map(t => {
            const stock = LOCAL_STOCKS.find(s => s.t === t);
            const style = sc(stock?.s || "");
            return (
              <button key={t} id={`quick-${t}`}
                onClick={() => submit(t)}
                disabled={loading}
                className="px-3 py-1 text-xs font-mono rounded-lg transition-all duration-200 disabled:opacity-40"
                style={{ color: style.text, background: style.bg, border: `1px solid ${style.border}` }}>
                {t}
              </button>
            );
          })}
        </div>
        {/* India row */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] self-center flex items-center gap-1 mr-1"
            style={{ color: "#ffb347" }}>
            <Star className="w-2.5 h-2.5" /> 🇮🇳 NSE:
          </span>
          {POPULAR_INDIA.map(t => {
            const stock = LOCAL_STOCKS.find(s => s.t === t);
            const style = sc(stock?.s || "Banking");
            return (
              <button key={t} id={`quick-${t}`}
                onClick={() => submit(t)}
                disabled={loading}
                className="px-3 py-1 text-xs font-mono rounded-lg transition-all duration-200 disabled:opacity-40"
                style={{ color: style.text, background: style.bg, border: `1px solid ${style.border}` }}>
                {t.replace(".NS", "")}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
