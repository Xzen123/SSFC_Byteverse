import React, { useState, useEffect, useRef } from "react";
import {
  BrowserRouter, Routes, Route, NavLink, useLocation, Navigate, useNavigate, Link,
} from "react-router-dom";
import {
  LayoutDashboard, TrendingUp, BarChart3,
  Brain, ChevronLeft, ChevronRight, Activity,
  Shield, Zap, Bot, Layers, Info, LogOut, User,
  ChevronDown, Bell, Settings, ChevronRight as Chevron,
  Search, Command,
} from "lucide-react";
import { fetchSystemStatus } from "./services/api";
import { AuthProvider, useAuth } from "./context/AuthContext";

import Dashboard     from "./pages/Dashboard";
import MarketsPage   from "./pages/MarketsPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import SectorsPage   from "./pages/SectorsPage";
import AboutPage     from "./pages/AboutPage";
import LoginPage     from "./pages/LoginPage";
import SignupPage    from "./pages/SignupPage";
import ProfilePage   from "./pages/ProfilePage";

const NAV = [
  { to: "/",          icon: LayoutDashboard, label: "Dashboard",  desc: "AI prediction" },
  { to: "/markets",   icon: TrendingUp,      label: "Markets",    desc: "Live overview" },
  { to: "/analytics", icon: BarChart3,       label: "Analytics",  desc: "SHAP & Granger" },
  { to: "/sectors",   icon: Layers,          label: "Sectors",    desc: "Industry impact" },
  { to: "/about",     icon: Info,            label: "About",      desc: "Pipeline docs" },
];

/* ── Protected Route ─────────────────────────────────────────── */
function ProtectedRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

/* ── Sidebar ─────────────────────────────────────────────────── */
function Sidebar({ collapsed, onToggle, systemStatus }) {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
      {/* Brand */}
      <div className="flex items-center gap-3 px-5 py-6 border-b" style={{ borderColor: "rgba(29,78,216,0.10)" }}>
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: "linear-gradient(135deg, #1d4ed8, #4f46e5)", boxShadow: "0 0 24px rgba(29,78,216,0.50)" }}
        >
          <Brain className="w-5 h-5 text-white" />
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <p className="text-base font-bold gradient-text leading-none">GVC</p>
            <p className="text-[10px] leading-none mt-1 whitespace-nowrap" style={{ color: "var(--text-muted)" }}>Intelligence Engine</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {!collapsed && <p className="label px-3 pb-3 pt-1 block" style={{ color: "var(--text-muted)" }}>Navigation</p>}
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
                <p className="text-[11px] mt-0.5 leading-none" style={{ color: "var(--text-muted)" }}>{desc}</p>
              </div>
            )}
          </NavLink>
        ))}
      </nav>

      {/* System status */}
      {!collapsed && (
        <div
          className="mx-3 mb-3 p-4 rounded-2xl space-y-3"
          style={{
            background: systemStatus?.ml_online
              ? "rgba(16,185,129,0.05)"
              : systemStatus === null ? "rgba(29,78,216,0.05)" : "rgba(239,68,68,0.05)",
            border: systemStatus?.ml_online
              ? "1px solid rgba(16,185,129,0.14)"
              : systemStatus === null ? "1px solid rgba(29,78,216,0.10)" : "1px solid rgba(239,68,68,0.18)",
          }}
        >
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${
              systemStatus?.ml_online ? "bg-emerald-400 animate-pulse"
              : systemStatus === null ? "bg-blue-400 animate-pulse" : "bg-red-400"
            }`} />
            <span className={`text-xs font-semibold ${
              systemStatus?.ml_online ? "text-emerald-400"
              : systemStatus === null ? "text-blue-400" : "text-red-400"
            }`}>
              {systemStatus?.ml_online ? "System Online" : systemStatus === null ? "Connecting…" : "ML Offline"}
            </span>
            {systemStatus?.model_version && (
              <span className="ml-auto text-[9px] font-mono" style={{ color: "var(--text-muted)" }}>{systemStatus.model_version}</span>
            )}
          </div>
          <div className="space-y-1.5">
            {[
              { label: "ML Service", ok: systemStatus?.ml_online  },
              { label: "FinBERT",    ok: systemStatus?.finbert_ok },
              { label: "Granger AI", ok: systemStatus?.granger_ok },
              { label: "HFT Watch",  ok: systemStatus?.hft_ok     },
            ].map(({ label, ok }) => (
              <div key={label} className="flex items-center gap-2">
                <div className={`w-1.5 h-1.5 rounded-full transition-colors ${
                  ok === undefined ? "bg-gray-700" : ok ? "bg-emerald-400" : "bg-red-400"
                }`} />
                <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>{label}</span>
                <span className={`ml-auto text-[10px] font-semibold ${
                  ok === undefined ? "text-gray-600" : ok ? "text-emerald-500" : "text-red-500"
                }`}>{ok === undefined ? "…" : ok ? "OK" : "ERR"}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* User mini-card at bottom (when expanded) */}
      {!collapsed && (
        <Link
          to="/profile"
          className="flex items-center gap-3 mx-3 mb-3 p-3.5 rounded-xl transition-all group"
          style={{ border: "1px solid rgba(29,78,216,0.09)", background: "rgba(29,78,216,0.04)" }}
        >
          <div className="user-avatar flex-shrink-0" style={{ width: 32, height: 32, fontSize: 11 }}>
            {user?.initials || "GV"}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold leading-none truncate" style={{ color: "var(--text-primary)" }}>{user?.name || "Analyst"}</p>
            <p className="text-[10px] leading-none mt-1 truncate" style={{ color: "var(--text-muted)" }}>{user?.email}</p>
          </div>
          <Settings className="w-3.5 h-3.5 transition-colors flex-shrink-0" style={{ color: "var(--text-muted)" }} />
        </Link>
      )}

      {/* Collapse toggle */}
      <button
        onClick={onToggle}
        className="flex items-center justify-center w-full h-11 transition-all"
        style={{
          borderTop: "1px solid rgba(29,78,216,0.09)",
          color: "var(--text-muted)",
        }}
        onMouseEnter={e => e.currentTarget.style.background = "rgba(29,78,216,0.07)"}
        onMouseLeave={e => e.currentTarget.style.background = "transparent"}
      >
        {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
      </button>
    </aside>
  );
}

/* ── Notification Bell ───────────────────────────────────────── */
function NotificationBell({ systemStatus }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Build live notifications from system status — no dummy data
  const NOTIFS = React.useMemo(() => {
    if (!systemStatus) return [];
    const now = new Date();
    const fmt = (d) => {
      const diff = Math.round((now - d) / 60000);
      if (diff < 1) return "just now";
      if (diff < 60) return `${diff}m ago`;
      return `${Math.round(diff/60)}h ago`;
    };
    const items = [];
    if (systemStatus.ml_online) {
      items.push({ id: 1, title: "ML Engine Online", sub: `Model ${systemStatus.model_version || "v6"} ready · ${systemStatus.trained_tickers || 0} tickers trained`, time: fmt(new Date(now - 2*60000)), dot: "#34d399", read: false });
    } else {
      items.push({ id: 1, title: "ML Engine Offline", sub: "Prediction pipeline unavailable — check backend logs", time: fmt(new Date(now - 5*60000)), dot: "#ef4444", read: false });
    }
    if (!systemStatus.finbert_ok) {
      items.push({ id: 2, title: "FinBERT Degraded", sub: "Sentiment model using fallback VADER+Lexicon", time: fmt(new Date(now - 8*60000)), dot: "#f59e0b", read: false });
    }
    if (systemStatus.granger_ok) {
      items.push({ id: 3, title: "Granger Engine OK", sub: "Causality analysis module operational", time: fmt(new Date(now - 30*60000)), dot: "#3b82f6", read: true });
    }
    if (systemStatus.hft_ok) {
      items.push({ id: 4, title: "HFT Bot Watch Active", sub: "Real-time volume anomaly detection running", time: fmt(new Date(now - 60*60000)), dot: "#818cf8", read: true });
    }
    return items;
  }, [systemStatus]);

  const unread = NOTIFS.filter(n => !n.read).length;

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        id="notification-bell-btn"
        onClick={() => setOpen(v => !v)}
        className="navbar-icon-btn relative"
        title="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="notif-badge">{unread}</span>
        )}
      </button>

      {open && (
        <div className="notif-dropdown animate-scale-in">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
            <p className="text-sm font-bold text-white">Notifications</p>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
              style={{ background: "rgba(59,130,246,0.15)", color: "#60a5fa" }}>
              {unread} new
            </span>
          </div>
          <div className="max-h-72 overflow-y-auto">
            {NOTIFS.map(n => (
              <div key={n.id} className={`notif-item ${!n.read ? "unread" : ""}`}>
                <span className="notif-dot" style={{ background: n.dot, boxShadow: `0 0 6px ${n.dot}` }} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-white">{n.title}</p>
                  <p className="text-[10px] text-gray-500 truncate">{n.sub}</p>
                </div>
                <span className="text-[10px] text-gray-600 flex-shrink-0">{n.time}</span>
              </div>
            ))}
          </div>
          <div className="p-2 border-t border-white/5">
            <button className="w-full text-center text-[11px] text-blue-400 hover:text-blue-300 py-1.5 rounded-lg hover:bg-white/[0.03] transition-all">
              View all notifications
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── User Avatar Dropdown ─────────────────────────────────────── */
function UserDropdown() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const handleLogout = () => { logout(); navigate("/login"); };

  const MENU = [
    { icon: User,     label: "Your Profile",    to: "/profile",   color: "text-gray-300" },
    { icon: Settings, label: "Preferences",     to: "/profile",   color: "text-gray-300" },
  ];

  return (
    <div ref={ref} className="relative">
      <button
        id="user-avatar-btn"
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-white/5 transition-all"
      >
        <div className="user-avatar">
          {user?.initials || <User className="w-3.5 h-3.5" />}
        </div>
        <div className="hidden md:block text-left">
          <p className="text-xs font-semibold text-white leading-none">{user?.name || "Trader"}</p>
          <p className="text-[10px] text-gray-500 leading-none mt-0.5 truncate max-w-[110px]">{user?.email}</p>
        </div>
        <ChevronDown className={`w-3.5 h-3.5 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="user-dropdown animate-scale-in">
          {/* Header */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-white/5">
            <div className="user-avatar flex-shrink-0">{user?.initials || "T"}</div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white leading-none">{user?.name}</p>
              <p className="text-[10px] text-gray-500 mt-0.5 truncate">{user?.email}</p>
            </div>
          </div>

          {/* Menu items */}
          <div className="p-1.5 space-y-0.5">
            {MENU.map(({ icon: Icon, label, to, color }) => (
              <Link
                key={label}
                to={to}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm ${color} hover:bg-white/[0.05] hover:text-white transition-all`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </Link>
            ))}
          </div>

          <div className="p-1.5 border-t border-white/5">
            <button
              id="logout-btn"
              onClick={handleLogout}
              className="flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-all"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Breadcrumb ──────────────────────────────────────────────── */
function Breadcrumb({ current }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] text-gray-600">SSFC</span>
      <Chevron className="w-3 h-3 text-gray-700" />
      <span className="text-[11px] font-semibold text-gray-300">{current.label}</span>
    </div>
  );
}

/* ── Navbar ──────────────────────────────────────────────────── */
function Navbar({ collapsed, systemStatus }) {
  const location = useLocation();
  const allPages = [...NAV, { to: "/profile", label: "Profile", desc: "Your account" }];
  const current = allPages.find(n => n.to === location.pathname) || NAV[0];
  /* Expose systemStatus down to notification bell via closure */

  return (
    <header className="navbar" style={{ marginLeft: collapsed ? 70 : 248 }}>

      {/* Left — title + breadcrumb */}
      <div className="flex flex-col justify-center flex-1 min-w-0">
        <Breadcrumb current={current} />
        <h2 className="text-sm font-bold text-white leading-none mt-0.5">{current.label}</h2>
      </div>

      {/* Center — system status pills */}
      <div className="hidden lg:flex items-center gap-2">
        <span className="navbar-pill">
          <span className="live-dot" style={{ width: 5, height: 5 }} />
          Live Data
        </span>
        <span className="navbar-pill">
          <Activity className="w-3 h-3 text-blue-400" />
          <span className="text-blue-400">FinBERT</span>
        </span>
        <span className="navbar-pill">
          <Shield className="w-3 h-3 text-purple-400" />
          <span className="text-purple-400">Granger</span>
        </span>
        <span className="navbar-pill">
          <Bot className="w-3 h-3 text-orange-400" />
          <span className="text-orange-400">HFT Watch</span>
        </span>
      </div>

      {/* Right — actions */}
      <div className="flex items-center gap-1.5">
        {/* Version tag */}
        <span className="text-[10px] font-mono hidden xl:block mr-2" style={{ color: "var(--text-muted)" }}>v6.0</span>

        {/* Notification bell */}
        <NotificationBell systemStatus={systemStatus} />

        {/* Divider */}
        <div className="w-px h-6 mx-1" style={{ background: "rgba(29,78,216,0.15)" }} />

        {/* User dropdown */}
        <UserDropdown />
      </div>
    </header>
  );
}

/* ── App Layout ──────────────────────────────────────────────── */
function AppLayout() {
  const [collapsed,    setCollapsed]    = useState(false);
  const [systemStatus, setSystemStatus] = useState(null);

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
    const interval = setInterval(check, 30000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  return (
    <div className="app-layout">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(c => !c)} systemStatus={systemStatus} />

      <div className={`main-content ${collapsed ? "sidebar-collapsed" : ""}`}>
        <Navbar collapsed={collapsed} systemStatus={systemStatus} />

        <main className="page-container">
          <Routes>
            <Route path="/"          element={<Dashboard />} />
            <Route path="/markets"   element={<MarketsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/sectors"   element={<SectorsPage />} />
            <Route path="/about"     element={<AboutPage />} />
            <Route path="/profile"   element={<ProfilePage />} />
          </Routes>
        </main>

        <footer
          className="py-5 px-8 flex items-center justify-between"
          style={{ borderTop: "1px solid rgba(29,78,216,0.08)" }}
        >
          <p className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
            GVC Intelligence Engine &nbsp;•&nbsp; Not financial advice
          </p>
          <p className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
            yfinance · GDELT · GNews · StockTwits · Reddit
          </p>
        </footer>
      </div>
    </div>
  );
}

/* ── Root ───────────────────────────────────────────────────── */
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login"  element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/*" element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          } />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
