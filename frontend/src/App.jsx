import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from "react";
import {
  BrowserRouter, Routes, Route, NavLink, useLocation, Navigate, useNavigate, Link,
} from "react-router-dom";
import {
  LayoutDashboard, TrendingUp, BarChart3, Layers, Info,
  Menu, X, ChevronLeft, ChevronRight, LogOut, User, Settings, ChevronDown, Bell,
} from "lucide-react";
import { fetchSystemStatus } from "./services/api";
import { AuthProvider, useAuth } from "./context/AuthContext";

import Dashboard     from "./pages/Dashboard";
import LoginPage     from "./pages/LoginPage";
import SignupPage    from "./pages/SignupPage";

const MarketsPage   = lazy(() => import("./pages/MarketsPage"));
const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage"));
const SectorsPage   = lazy(() => import("./pages/SectorsPage"));
const AboutPage     = lazy(() => import("./pages/AboutPage"));
const ProfilePage   = lazy(() => import("./pages/ProfilePage"));

const NAV_ITEMS = [
  { to: "/",          icon: LayoutDashboard, label: "Dashboard" },
  { to: "/markets",   icon: TrendingUp,      label: "Markets" },
  { to: "/analytics", icon: BarChart3,       label: "Analytics" },
  { to: "/sectors",   icon: Layers,          label: "Sectors" },
  { to: "/about",     icon: Info,            label: "About" },
];

function ProtectedRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

function NavList({ collapsed = false, onNavigate }) {
  return (
    <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          onClick={onNavigate}
          title={collapsed ? label : undefined}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              isActive
                ? "bg-neutral-800 text-neutral-100"
                : "text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800/50"
            }`
          }
        >
          <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">{label}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

function SystemStatusPopover({ systemStatus }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const isOnline = Boolean(systemStatus?.ml_online);
  const isChecking = systemStatus === null;
  const statusLabel = isChecking ? "Checking..." : isOnline ? "Engine Online" : "ML Offline";

  const items = systemStatus
    ? [
        { label: "ML Service", ok: systemStatus.ml_online },
        { label: "Sentiment",  ok: systemStatus.finbert_ok },
        { label: "Granger AI", ok: systemStatus.granger_ok },
        { label: "HFT Watch",  ok: systemStatus.hft_ok },
      ]
    : [];

  return (
    <div ref={containerRef} className="relative">
      <button
        id="notification-bell-btn"
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="System status notifications"
        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-neutral-800 bg-neutral-900 hover:bg-neutral-800 text-xs text-neutral-300 transition-colors"
      >
        <span
          className={`w-2 h-2 rounded-full ${
            isChecking ? "bg-neutral-500" : isOnline ? "bg-emerald-500" : "bg-red-500"
          }`}
          aria-hidden="true"
        />
        <span className="hidden sm:inline">{statusLabel}</span>
        <Bell className="w-3.5 h-3.5 text-neutral-400" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="System status"
          className="absolute right-0 mt-2 w-64 rounded-xl bg-neutral-900 border border-neutral-800 shadow-xl z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-100">Pipeline Status</span>
            <span className="text-xs font-mono text-neutral-400">
              {systemStatus?.model_version || "v7"}
            </span>
          </div>
          <div className="p-3 space-y-2">
            {items.length === 0 ? (
              <p className="text-xs text-neutral-400 py-2">Checking backend services...</p>
            ) : (
              items.map(({ label, ok }) => (
                <div key={label} className="flex items-center justify-between text-xs py-1">
                  <span className="text-neutral-300">{label}</span>
                  <span className={`font-mono ${ok ? "text-emerald-400" : "text-red-400"}`}>
                    {ok ? "OK" : "OFFLINE"}
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="px-4 py-2.5 border-t border-neutral-800 bg-neutral-950/60">
            <Link
              to="/about"
              onClick={() => setOpen(false)}
              className="block text-xs text-blue-400 hover:text-blue-300"
            >
              View pipeline architecture
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function UserDropdown() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        id="user-avatar-btn"
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        className="inline-flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-neutral-800 transition-colors"
      >
        <div className="w-7 h-7 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center text-xs font-semibold text-neutral-100">
          {user?.initials || "T"}
        </div>
        <span className="hidden md:inline text-xs font-medium text-neutral-200 max-w-[120px] truncate">
          {user?.name || "Trader"}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-neutral-400" aria-hidden="true" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-xl bg-neutral-900 border border-neutral-800 shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-800">
            <p className="text-sm font-medium text-neutral-100 truncate">{user?.name}</p>
            <p className="text-xs text-neutral-400 truncate mt-0.5">{user?.email}</p>
          </div>
          <div className="p-1.5 space-y-0.5">
            <Link
              to="/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-neutral-300 hover:text-white hover:bg-neutral-800"
            >
              <User className="w-4 h-4" aria-hidden="true" />
              Profile & Settings
            </Link>
            <Link
              to="/about"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-neutral-300 hover:text-white hover:bg-neutral-800"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              Pipeline Docs
            </Link>
          </div>
          <div className="p-1.5 border-t border-neutral-800">
            <button
              id="logout-btn"
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-red-400 hover:bg-red-950/50"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [systemStatus, setSystemStatus] = useState(null);
  const drawerRef = useRef(null);
  const location = useLocation();
  const { user, preferences } = useAuth();

  const allPages = [...NAV_ITEMS, { to: "/profile", label: "Profile" }];
  const current = allPages.find((n) => n.to === location.pathname) || NAV_ITEMS[0];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const s = await fetchSystemStatus();
      if (!cancelled) setSystemStatus(s);
    };
    check();
    const interval = setInterval(check, 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const openDrawer = useCallback(() => {
    const dialog = drawerRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      setDrawerOpen(true);
    }
  }, []);

  const closeDrawer = useCallback(() => {
    const dialog = drawerRef.current;
    if (dialog && dialog.open) {
      dialog.close();
    }
    setDrawerOpen(false);
  }, []);

  const handleDialogClick = (e) => {
    if (e.target === drawerRef.current) {
      closeDrawer();
    }
  };

  return (
    <div className="min-h-screen flex bg-neutral-950 text-neutral-100">
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden md:flex flex-col flex-shrink-0 bg-neutral-900/60 border-r border-neutral-800 sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        <div className="h-14 flex items-center gap-3 px-4 border-b border-neutral-800">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center flex-shrink-0 text-xs font-bold text-white">
            G
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-sm font-semibold text-neutral-100 leading-none">GVC</p>
              <p className="text-xs text-neutral-400 leading-none mt-1 truncate">SSFC Engine</p>
            </div>
          )}
        </div>

        <NavList collapsed={collapsed} />

        {!collapsed && (
          <Link
            to="/profile"
            className="flex items-center gap-2.5 mx-3 mb-3 p-2.5 rounded-lg border border-neutral-800 bg-neutral-900 hover:bg-neutral-800/80 transition-colors"
          >
            <div className="w-7 h-7 rounded-full bg-neutral-800 flex items-center justify-center text-xs font-semibold text-neutral-200 flex-shrink-0">
              {user?.initials || "T"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-neutral-200 truncate">{user?.name || "Trader"}</p>
              <p className="text-xs text-neutral-500 truncate">{user?.email}</p>
            </div>
          </Link>
        )}

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="h-10 flex items-center justify-center border-t border-neutral-800 text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800/50 transition-colors"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </aside>

      {/* Mobile navigation drawer (<dialog>) */}
      <dialog
        id="mobile-nav-drawer"
        ref={drawerRef}
        aria-label="Navigation menu"
        onClose={() => setDrawerOpen(false)}
        onClick={handleDialogClick}
        className="nav-drawer"
      >
        <div className="h-full flex flex-col">
          <div className="h-14 flex items-center justify-between px-4 border-b border-neutral-800">
            <span className="text-sm font-semibold text-neutral-100">GVC Intelligence</span>
            <button
              type="button"
              autoFocus
              onClick={closeDrawer}
              aria-label="Close navigation menu"
              className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <NavList onNavigate={closeDrawer} />
        </div>
      </dialog>

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 sticky top-0 z-30 bg-neutral-950 border-b border-neutral-800 px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={openDrawer}
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              aria-label="Open navigation menu"
              className="md:hidden p-2 -ml-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-neutral-100 truncate">{current.label}</h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs font-mono text-neutral-500">
              {systemStatus?.model_version || "v7"}
            </span>
            <SystemStatusPopover systemStatus={systemStatus} />
            <UserDropdown />
          </div>
        </header>

        <main
          className={`flex-1 w-full max-w-[1440px] mx-auto px-4 md:px-6 ${
            preferences?.compactView ? "py-4" : "py-6 md:py-8"
          }`}
        >
          <Suspense fallback={<div className="py-12 text-center text-sm text-neutral-400">Loading view...</div>}>
            <Routes>
              <Route path="/"          element={<Dashboard />} />
              <Route path="/markets"   element={<MarketsPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/sectors"   element={<SectorsPage />} />
              <Route path="/about"     element={<AboutPage />} />
              <Route path="/profile"   element={<ProfilePage />} />
              <Route path="*"          element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>

        <footer className="border-t border-neutral-800 px-4 md:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
          <span>GVC Intelligence Engine · Not financial advice</span>
          <span className="font-mono">yfinance · GDELT · Google News · StockTwits · Reddit</span>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login"  element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
