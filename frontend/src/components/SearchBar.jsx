import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { Search, Loader2, X, TrendingUp } from "lucide-react";
import { searchTicker } from "../services/api";
import { Button } from "./ui/Button";

const LOCAL_STOCKS = [
  { t: "AAPL", n: "Apple Inc.", s: "Technology", e: "NASDAQ" },
  { t: "MSFT", n: "Microsoft Corporation", s: "Technology", e: "NASDAQ" },
  { t: "GOOGL", n: "Alphabet Inc.", s: "Technology", e: "NASDAQ" },
  { t: "AMZN", n: "Amazon.com Inc.", s: "Consumer", e: "NASDAQ" },
  { t: "META", n: "Meta Platforms Inc.", s: "Technology", e: "NASDAQ" },
  { t: "NVDA", n: "NVIDIA Corporation", s: "Technology", e: "NASDAQ" },
  { t: "TSLA", n: "Tesla Inc.", s: "Automotive", e: "NASDAQ" },
  { t: "JPM", n: "JPMorgan Chase & Co.", s: "Financials", e: "NYSE" },
  { t: "GS", n: "Goldman Sachs Group", s: "Financials", e: "NYSE" },
  { t: "XOM", n: "Exxon Mobil Corporation", s: "Energy", e: "NYSE" },
  { t: "BA", n: "Boeing Company", s: "Defense", e: "NYSE" },
  { t: "LMT", n: "Lockheed Martin", s: "Defense", e: "NYSE" },
  { t: "PLTR", n: "Palantir Technologies", s: "Technology", e: "NYSE" },
  { t: "COIN", n: "Coinbase Global", s: "Financials", e: "NASDAQ" },
  { t: "SPY", n: "SPDR S&P 500 ETF", s: "ETF", e: "NYSE" },
  { t: "RELIANCE.NS", n: "Reliance Industries Ltd", s: "Energy", e: "NSE" },
  { t: "TCS.NS", n: "Tata Consultancy Services", s: "IT Services", e: "NSE" },
  { t: "HDFCBANK.NS", n: "HDFC Bank Ltd", s: "Banking", e: "NSE" },
  { t: "INFY.NS", n: "Infosys Ltd", s: "IT Services", e: "NSE" },
  { t: "SBIN.NS", n: "State Bank of India", s: "Banking", e: "NSE" },
  { t: "TATAMOTORS.NS", n: "Tata Motors Ltd", s: "Automotive", e: "NSE" },
  { t: "HAL.NS", n: "Hindustan Aeronautics Ltd", s: "Defense", e: "NSE" },
  { t: "ADANIENT.NS", n: "Adani Enterprises Ltd", s: "Conglomerate", e: "NSE" },
];

const POPULAR_US = ["AAPL", "TSLA", "NVDA", "MSFT", "META", "AMZN"];
const POPULAR_INDIA = ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "SBIN.NS", "HAL.NS"];

function localMatch(q) {
  const ql = q.toLowerCase();
  return LOCAL_STOCKS
    .map((s) => {
      const tl = s.t.toLowerCase();
      const nl = s.n.toLowerCase();
      let score = 0;
      if (tl === ql) score = 100;
      else if (tl.startsWith(ql)) score = 90;
      else if (nl.startsWith(ql)) score = 70;
      else if (tl.includes(ql)) score = 50;
      else if (nl.includes(ql)) score = 35;
      return { ticker: s.t, name: s.n, sector: s.s, exchange: s.e, type: "Stock", _score: score };
    })
    .filter((s) => s._score > 0)
    .sort((a, b) => b._score - a._score)
    .slice(0, 8);
}

export default function SearchBar({ onSearch, loading }) {
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const [results, setResults] = useState([]);
  const [fetching, setFetching] = useState(false);

  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const abortRef = useRef(null);

  const localResults = useMemo(
    () => (value.trim().length > 0 ? localMatch(value.trim()) : []),
    [value]
  );

  const suggestions = results.length > 0 ? results : localResults;

  const fetchSuggestions = useCallback(async (q) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setFetching(true);
    try {
      const data = await searchTicker(q, 8, controller.signal);
      if (!controller.signal.aborted) {
        setResults(data?.results || []);
      }
    } catch (err) {
      if (err?.name !== "CanceledError" && err?.name !== "AbortError") {
        setResults([]);
      }
    } finally {
      if (!controller.signal.aborted) {
        setFetching(false);
      }
    }
  }, []);

  useEffect(() => {
    const q = value.trim();
    if (!q) {
      abortRef.current?.abort();
      setResults([]);
      setFetching(false);
      return;
    }
    const timer = setTimeout(() => fetchSuggestions(q), 280);
    return () => clearTimeout(timer);
  }, [value, fetchSuggestions]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    const onDown = (e) => {
      if (!dropdownRef.current?.contains(e.target) && e.target !== inputRef.current) {
        setOpen(false);
        setCursor(-1);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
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

  const handleKeyDown = (e) => {
    if (!open || suggestions.length === 0) {
      if (e.key === "Enter") submit();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      cursor >= 0 ? submit(suggestions[cursor].ticker) : submit();
    } else if (e.key === "Escape") {
      setOpen(false);
      setCursor(-1);
    } else if (e.key === "Tab" && cursor >= 0) {
      e.preventDefault();
      setValue(suggestions[cursor].ticker);
      setCursor(-1);
    }
  };

  const clear = () => {
    setValue("");
    setOpen(false);
    setCursor(-1);
    setResults([]);
    inputRef.current?.focus();
  };

  const isOpen = open && value.trim().length > 0;

  return (
    <div className="w-full max-w-2xl">
      <div className="relative">
        <div className="flex items-center rounded-xl bg-neutral-900 border border-neutral-800 focus-within:border-blue-500 transition-colors">
          <div className="pl-3.5 flex-shrink-0">
            {fetching ? (
              <Loader2 className="w-4 h-4 text-blue-400 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="w-4 h-4 text-neutral-400" aria-hidden="true" />
            )}
          </div>

          <input
            ref={inputRef}
            id="stock-search"
            name="ticker"
            type="text"
            value={value}
            onChange={(e) => {
              const v = e.target.value.toUpperCase();
              setValue(v);
              setCursor(-1);
              setOpen(v.trim().length > 0);
            }}
            onFocus={() => {
              if (value.trim()) setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search ticker or company (e.g., AAPL, TSLA, RELIANCE.NS)"
            disabled={loading}
            maxLength={15}
            autoComplete="off"
            spellCheck={false}
            aria-label="Stock ticker search"
            className="flex-1 bg-transparent text-neutral-100 placeholder:text-neutral-500 px-3 py-2.5 text-sm font-mono outline-none min-w-0"
          />

          {value && !loading && (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear search"
              className="p-1.5 mr-1 text-neutral-400 hover:text-neutral-100 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div className="p-1.5">
            <Button
              id="search-submit"
              onClick={() => submit()}
              disabled={loading || !value.trim()}
              size="sm"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Analyzing
                </>
              ) : (
                <>
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  Predict
                </>
              )}
            </Button>
          </div>
        </div>

        {isOpen && (
          <div
            ref={dropdownRef}
            className="absolute top-full left-0 right-0 z-40 mt-2 rounded-xl bg-neutral-900 border border-neutral-800 shadow-xl overflow-hidden"
          >
            <div className="px-4 py-2 border-b border-neutral-800 flex items-center justify-between text-xs text-neutral-400">
              <span>
                {fetching
                  ? "Searching markets..."
                  : suggestions.length > 0
                  ? `${suggestions.length} match${suggestions.length !== 1 ? "es" : ""}${results.length > 0 ? " · Live" : " · Local"}`
                  : "No matching symbols"}
              </span>
              <span className="hidden sm:inline font-mono">Enter to run</span>
            </div>

            {suggestions.length > 0 ? (
              <div className="divide-y divide-neutral-800/70 max-h-72 overflow-y-auto">
                {suggestions.map((s, i) => (
                  <button
                    key={`${s.ticker}-${i}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      submit(s.ticker);
                    }}
                    onMouseEnter={() => setCursor(i)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                      i === cursor ? "bg-neutral-800" : "hover:bg-neutral-800/50"
                    }`}
                  >
                    <span className="font-mono text-sm font-semibold text-neutral-100 w-28 flex-shrink-0 truncate">
                      {s.ticker}
                    </span>
                    <span className="flex-1 text-xs text-neutral-300 truncate min-w-0">
                      {s.name}
                    </span>
                    <span className="text-xs text-neutral-400 hidden sm:inline flex-shrink-0">
                      {s.sector || s.type}
                    </span>
                    <span className="text-xs font-mono text-neutral-500 hidden md:inline w-16 text-right flex-shrink-0">
                      {s.exchange}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              !fetching && (
                <div className="px-4 py-4 flex items-center justify-between gap-4">
                  <span className="text-xs text-neutral-400">No suggestions for "{value}".</span>
                  <Button variant="ghost" size="sm" onMouseDown={(e) => { e.preventDefault(); submit(); }}>
                    Run "{value}" anyway
                  </Button>
                </div>
              )
            )}
          </div>
        )}
      </div>

      {/* Quick picks */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs text-neutral-500">US:</span>
        {POPULAR_US.map((t) => (
          <button
            key={t}
            id={`quick-${t}`}
            type="button"
            onClick={() => submit(t)}
            disabled={loading}
            className="px-2.5 py-1 rounded-md text-xs font-mono bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white hover:border-neutral-700 disabled:opacity-40 transition-colors"
          >
            {t}
          </button>
        ))}
        <span className="text-xs text-neutral-500 ml-1">NSE:</span>
        {POPULAR_INDIA.map((t) => (
          <button
            key={t}
            id={`quick-${t}`}
            type="button"
            onClick={() => submit(t)}
            disabled={loading}
            className="px-2.5 py-1 rounded-md text-xs font-mono bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white hover:border-neutral-700 disabled:opacity-40 transition-colors"
          >
            {t.replace(".NS", "")}
          </button>
        ))}
      </div>
    </div>
  );
}
