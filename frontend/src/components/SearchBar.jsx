import React, { useState, useRef } from "react";
import { Search, TrendingUp, Loader2 } from "lucide-react";

const POPULAR_TICKERS = ["AAPL", "TSLA", "NVDA", "MSFT", "AMZN", "GOOGL", "META", "JPM"];

export default function SearchBar({ onSearch, loading }) {
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (value.trim() && !loading) {
      onSearch(value.trim().toUpperCase());
    }
  };

  const handleQuickPick = (ticker) => {
    setValue(ticker);
    onSearch(ticker);
    inputRef.current?.blur();
  };

  return (
    <div className="w-full max-w-2xl mx-auto">
      <form onSubmit={handleSubmit} className="relative">
        <div className={`relative flex items-center transition-all duration-300 rounded-2xl ${
          focused ? "ring-2 ring-primary-500/40" : ""
        }`}
             style={{
               background: "rgba(15, 22, 41, 0.9)",
               border: focused ? "1px solid rgba(59, 130, 246, 0.5)" : "1px solid rgba(59, 130, 246, 0.15)",
               boxShadow: focused ? "0 0 30px rgba(59, 130, 246, 0.15)" : "none",
             }}>
          <div className="pl-5 text-gray-500">
            <Search className="w-5 h-5" />
          </div>
          <input
            ref={inputRef}
            id="stock-search"
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value.toUpperCase())}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Enter ticker symbol (e.g. AAPL, TSLA, NVDA)..."
            disabled={loading}
            maxLength={10}
            className="flex-1 bg-transparent text-white placeholder-gray-500 px-4 py-4 text-base font-mono outline-none disabled:opacity-50"
            autoComplete="off"
            autoCapitalize="characters"
          />
          <button
            id="search-submit"
            type="submit"
            disabled={loading || !value.trim()}
            className="m-2 btn-primary flex items-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <TrendingUp className="w-4 h-4" />
            )}
            {loading ? "Analyzing..." : "Predict"}
          </button>
        </div>
      </form>

      {/* Quick picks */}
      <div className="flex flex-wrap justify-center gap-2 mt-4">
        <span className="text-xs text-gray-600 mr-1 self-center">Quick:</span>
        {POPULAR_TICKERS.map((t) => (
          <button
            key={t}
            id={`quick-${t}`}
            onClick={() => handleQuickPick(t)}
            disabled={loading}
            className="px-3 py-1 text-xs font-mono rounded-lg text-gray-400 hover:text-primary-400 hover:bg-primary-500/10 border border-gray-700/50 hover:border-primary-500/30 transition-all duration-200 disabled:opacity-40"
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}
