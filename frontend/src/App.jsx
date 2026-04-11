import React, { useState, useCallback } from "react";
import Dashboard from "./pages/Dashboard";
import { TrendingUp, Activity, Shield } from "lucide-react";

export default function App() {
  return (
    <div className="min-h-screen font-sans">
      {/* ── Navbar ─────────────────────────────────────────────────────────── */}
      <nav className="sticky top-0 z-50 border-b border-primary-600/10 backdrop-blur-xl"
           style={{ background: "rgba(3, 7, 18, 0.85)" }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center animate-glow"
                   style={{ background: "linear-gradient(135deg, #2563eb, #7c3aed)" }}>
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold gradient-text leading-none">
                  Authority Predictor
                </h1>
                <p className="text-xs text-gray-500 leading-none">AI-Powered Stock Intelligence</p>
              </div>
            </div>

            {/* Status badges */}
            <div className="hidden sm:flex items-center gap-3">
              <span className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-400/10 px-3 py-1.5 rounded-full border border-emerald-400/20">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
                Live Data
              </span>
              <span className="flex items-center gap-1.5 text-xs text-blue-400 bg-blue-400/10 px-3 py-1.5 rounded-full border border-blue-400/20">
                <Shield className="w-3 h-3" />
                Authority-Verified
              </span>
            </div>
          </div>
        </div>
      </nav>

      {/* ── Main content ────────────────────────────────────────────────────── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Dashboard />
      </main>

      {/* ── Footer ─────────────────────────────────────────────────────────── */}
      <footer className="mt-16 border-t border-primary-600/10 py-6 text-center text-xs text-gray-600">
        <p>Authority-Based Stock Predictor • Free data sources: yfinance, GDELT • Not financial advice</p>
      </footer>
    </div>
  );
}
