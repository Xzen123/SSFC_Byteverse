import React, { useState, useEffect } from "react";
import { BrowserRouter, Routes, Route, NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard, TrendingUp, BarChart3, Globe2,
  Brain, ChevronLeft, ChevronRight, Activity,
  Shield, Zap, Bot, Layers, Menu, X, Info
} from "lucide-react";
import { fetchSystemStatus } from "./services/api";

import Dashboard from "./pages/Dashboard";
import MarketsPage from "./pages/MarketsPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import SectorsPage from "./pages/SectorsPage";
import AboutPage from "./pages/AboutPage";

const NAV = [
  { to: "/",          icon: LayoutDashboard, label: "Dashboard",  desc: "AI prediction" },
  { to: "/markets",   icon: TrendingUp,      label: "Markets",    desc: "Live overview" },
  { to: "/analytics", icon: BarChart3,       label: "Analytics",  desc: "SHAP & Granger" },
  { to: "/sectors",   icon: Layers,          label: "Sectors",    desc: "Industry impact" },
  { to: "/about",     icon: Info,            label: "About",      desc: "Pipeline docs" },
];

function Sidebar({ collapsed, onToggle, systemStatus }) {
  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
      {/* Brand */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-white/5">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: "linear-gradient(135deg, #2563eb, #7c3aed)", boxShadow: "0 0 20px rgba(37,99,235,0.4)" }}
        >
          <Brain className="w-5 h-5 text-white" />
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <p className="text-base font-bold gradient-text leading-none">SSFC</p>
            <p className="text-[10px] text-gray-500 leading-none mt-0.5 whitespace-nowrap">Social Signal Financial</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {!collapsed && (
          <p className="label px-2 pb-2 pt-1">Navigation</p>
        )}
        {NAV.map(({ to, icon: Icon, label, desc }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
            title={collapsed ? label : undefined}
          >
            <Icon className="nav-icon w-4 h-4" />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm leading-none">{label}</p>
                <p className="text-[10px] text-gray-600 mt-0.5 leading-none">{desc}</p>
              </div>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Status */}
      {!collapsed && (
        <div className="p-3 m-3 rounded-xl space-y-2" style={{ background: "rgba(16,185,129,0.06)", border: "1px solid rgba(16,185,129,0.12)" }}>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${systemStatus?.ml_online ? "bg-emerald-400 animate-pulse" : "bg-red-400"}`} />
            <span className={`text-xs font-semibold ${systemStatus?.ml_online ? "text-emerald-400" : "text-red-400"}`}>
              {systemStatus?.ml_online ? "System Online" : systemStatus === null ? "Checking…" : "ML Offline"}
            </span>
          </div>
          <div className="space-y-1">
            {[
              { icon: Activity,  label: "ML Service", ok: systemStatus?.ml_online  },
              { icon: Shield,    label: "FinBERT",    ok: systemStatus?.finbert_ok },
              { icon: Zap,       label: "Granger AI", ok: systemStatus?.granger_ok },
              { icon: Bot,       label: "HFT Watch",  ok: systemStatus?.hft_ok     },
            ].map(({ icon: Icon, label, ok }) => (
              <div key={label} className="flex items-center gap-2">
                <div className={`w-1.5 h-1.5 rounded-full transition-colors ${
                  ok === undefined ? "bg-gray-700" : ok ? "bg-emerald-400" : "bg-red-400"
                }`} />
                <span className="text-[10px] text-gray-400">{label}</span>
                {systemStatus?.model_version && label === "ML Service" && (
                  <span className="ml-auto text-[9px] font-mono text-gray-600">{systemStatus.model_version}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapse toggle */}
      <button
        onClick={onToggle}
        className="flex items-center justify-center w-full h-10 border-t border-white/5
                   text-gray-500 hover:text-white hover:bg-white/5 transition-all"
      >
        {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
      </button>
    </aside>
  );
}

function Topbar({ collapsed }) {
  const location = useLocation();
  const current = NAV.find(n => n.to === location.pathname) || NAV[0];

  return (
    <header className={`topbar ${collapsed ? "sidebar-collapsed" : ""}`} style={{ marginLeft: collapsed ? 68 : 240 }}>
      {/* Page title */}
      <div className="flex-1">
        <h2 className="text-sm font-semibold text-white">{current.label}</h2>
        <p className="text-[10px] text-gray-500">{current.desc}</p>
      </div>

      {/* Status pills */}
      <div className="hidden md:flex items-center gap-2">
        <span className="badge badge-neutral text-[10px]">
          <span className="live-dot" style={{ width: 5, height: 5 }} />
          Live Data
        </span>
        <span className="badge badge-neutral text-[10px]">
          <Activity className="w-3 h-3 text-blue-400" />
          FinBERT
        </span>
        <span className="badge badge-neutral text-[10px]">
          <Shield className="w-3 h-3 text-purple-400" />
          Granger
        </span>
        <span className="badge badge-neutral text-[10px]">
          <Bot className="w-3 h-3 text-orange-400" />
          HFT Watch
        </span>
      </div>

      {/* Version */}
      <span className="text-[10px] text-gray-600 font-mono hidden lg:block">v2.0.0-beta</span>
    </header>
  );
}

function AppLayout() {
  const [collapsed,     setCollapsed]     = useState(false);
  const [systemStatus,  setSystemStatus]  = useState(null);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const s = await fetchSystemStatus();
        if (!cancelled) setSystemStatus(s);
      } catch {
        if (!cancelled) setSystemStatus({ ml_online: false, finbert_ok: false, granger_ok: false, hft_ok: false });
      }
    };
    check();
    const interval = setInterval(check, 30000); // re-check every 30s
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  return (
    <div className="app-layout">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} systemStatus={systemStatus} />

      <div className={`main-content ${collapsed ? "sidebar-collapsed" : ""}`}>
        <Topbar collapsed={collapsed} />

        <main className="page-container">
          <Routes>
            <Route path="/"          element={<Dashboard />} />
            <Route path="/markets"   element={<MarketsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/sectors"   element={<SectorsPage />} />
            <Route path="/about"     element={<AboutPage />} />
          </Routes>
        </main>

        <footer className="border-t border-white/5 py-4 px-6 flex items-center justify-between">
          <p className="text-[10px] text-gray-600">
            SSFC — Social Signal Financial Causality Platform &nbsp;•&nbsp; Not financial advice
          </p>
          <p className="text-[10px] text-gray-700 font-mono">
            Data: yfinance · GDELT · GNews · StockTwits · Reddit
          </p>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}
