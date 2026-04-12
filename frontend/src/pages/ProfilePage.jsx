import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  User, Mail, Shield, Bell, Palette, Clock, Brain, Activity,
  TrendingUp, BarChart3, Bot, Zap, Edit2, Save, X, CheckCircle2,
  LogOut, Globe2, Layers, Star, ChevronRight, Lock, Eye, EyeOff,
  Calendar, Award, Target
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

/* ── Stat Card ─────────────────────────────────────────────── */
function StatCard({ icon: Icon, label, value, sub, color }) {
  return (
    <div className="profile-stat-card">
      <div className="profile-stat-icon" style={{ background: color + "15", border: `1px solid ${color}25` }}>
        <Icon className="w-5 h-5" style={{ color }} />
      </div>
      <div>
        <p className="text-2xl font-bold font-mono text-white leading-none">{value}</p>
        <p className="text-xs text-gray-400 mt-0.5">{label}</p>
        {sub && <p className="text-[10px] text-gray-600 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

/* ── Section header ─────────────────────────────────────────── */
function SectionHeader({ icon: Icon, title, desc }) {
  return (
    <div className="flex items-center gap-3 mb-5">
      <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/15 flex items-center justify-center flex-shrink-0">
        <Icon className="w-4 h-4 text-blue-400" />
      </div>
      <div>
        <h3 className="text-sm font-bold text-white">{title}</h3>
        {desc && <p className="text-[11px] text-gray-500 mt-0.5">{desc}</p>}
      </div>
    </div>
  );
}

/* ── Toggle Switch ──────────────────────────────────────────── */
function Toggle({ checked, onChange, id }) {
  return (
    <button
      id={id}
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`profile-toggle ${checked ? "checked" : ""}`}
    >
      <span className="profile-toggle-thumb" />
    </button>
  );
}

/* ══════════════════════════════════════════════════════════════
   PROFILE PAGE
════════════════════════════════════════════════════════════════ */
export default function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  /* Edit mode for account info */
  const [editing, setEditing]   = useState(false);
  const [editName, setEditName] = useState(user?.name || "");
  const [editEmail, setEditEmail] = useState(user?.email || "");
  const [saved, setSaved]       = useState(false);

  /* Password section */
  const [showPwSection, setShowPwSection] = useState(false);
  const [newPw, setNewPw]       = useState("");
  const [showNewPw, setShowNewPw] = useState(false);

  /* Preferences */
  const [prefs, setPrefs] = useState({
    emailAlerts:    true,
    hftAlerts:      true,
    ultimatumAlerts: true,
    darkMode:       true,
    compactView:    false,
    autoRefresh:    true,
    showConfidence: true,
    showShap:       false,
  });

  const togglePref = (key) => setPrefs(p => ({ ...p, [key]: !p[key] }));

  const handleSave = () => {
    // In a real app this would call an API
    setSaved(true);
    setEditing(false);
    setTimeout(() => setSaved(false), 3000);
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const joinDate = user?.loginAt
    ? new Date(user.loginAt).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" })
    : "—";

  const ACTIVITY = [
    { label: "TSLA predicted",    time: "2 hrs ago",   icon: TrendingUp, color: "#10b981", delta: "+3.2%" },
    { label: "RELIANCE.NS analyzed", time: "5 hrs ago", icon: Brain,      color: "#3b82f6", delta: "+1.8%" },
    { label: "NVDA signal alert",  time: "Yesterday",  icon: Bell,       color: "#f59e0b", delta: "⚠️ HFT" },
    { label: "HDFCBANK backtested", time: "2 days ago", icon: BarChart3,  color: "#8b5cf6", delta: "89% match" },
    { label: "TCS.NS geo risk",    time: "3 days ago",  icon: Globe2,     color: "#ef4444", delta: "High" },
  ];

  const BADGES = [
    { icon: Star,   label: "Early Adopter",   color: "#f59e0b", earned: true },
    { icon: Target, label: "First Prediction", color: "#10b981", earned: true },
    { icon: Award,  label: "Market Explorer",  color: "#3b82f6", earned: true },
    { icon: Shield, label: "Risk Analyst",     color: "#8b5cf6", earned: false },
    { icon: Brain,  label: "AI Mastery",       color: "#ec4899", earned: false },
    { icon: Zap,    label: "100 Predictions",  color: "#f97316", earned: false },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* ── Hero header ─────────────────────────────────────────── */}
      <div className="profile-hero">
        {/* Background glow */}
        <div className="profile-hero-glow" />

        <div className="relative flex flex-wrap items-end gap-6">
          {/* Avatar */}
          <div className="profile-avatar-lg">
            {user?.initials || "T"}
            <span className="profile-avatar-online" />
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-3 mb-1">
              <h1 className="text-2xl font-extrabold text-white">{user?.name || "Trader"}</h1>
              <span className="badge badge-neutral text-[10px]">
                <span className="live-dot" style={{ width: 5, height: 5 }} />
                Active
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold"
                style={{ background: "rgba(37,99,235,0.15)", color: "#60a5fa", border: "1px solid rgba(59,130,246,0.25)" }}>
                Research Tier
              </span>
            </div>
            <p className="text-sm text-gray-400">{user?.email}</p>
            <div className="flex items-center gap-1 mt-1.5">
              <Calendar className="w-3.5 h-3.5 text-gray-600" />
              <span className="text-[11px] text-gray-500">Session started {joinDate}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {!editing ? (
              <button
                id="edit-profile-btn"
                onClick={() => setEditing(true)}
                className="btn-ghost text-sm gap-2"
              >
                <Edit2 className="w-4 h-4" />
                Edit Profile
              </button>
            ) : (
              <>
                <button onClick={() => setEditing(false)} className="btn-ghost text-sm gap-2">
                  <X className="w-4 h-4" />
                  Cancel
                </button>
                <button id="save-profile-btn" onClick={handleSave} className="btn-primary text-sm gap-2">
                  <Save className="w-4 h-4" />
                  Save
                </button>
              </>
            )}
          </div>
        </div>

        {/* Saved flash */}
        {saved && (
          <div className="mt-4 flex items-center gap-2 px-4 py-2 rounded-xl text-emerald-400 text-sm animate-fade-in"
            style={{ background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.2)" }}>
            <CheckCircle2 className="w-4 h-4" />
            Profile updated successfully
          </div>
        )}
      </div>

      {/* ── Stats row ────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard icon={TrendingUp} label="Predictions Run"   value="—"  sub="All time"       color="#10b981" />
        <StatCard icon={Activity}   label="Signals Analyzed"  value="—"  sub="Social + News"  color="#3b82f6" />
        <StatCard icon={Bot}        label="HFT Alerts"        value="—"  sub="Bot detections" color="#f59e0b" />
        <StatCard icon={BarChart3}  label="Accuracy Score"    value="—"  sub="Backtest avg"   color="#8b5cf6" />
      </div>

      {/* ── Main grid ────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* LEFT — Account + Password ── */}
        <div className="lg:col-span-2 space-y-6">

          {/* Account Information */}
          <div className="glass-card p-6">
            <SectionHeader icon={User} title="Account Information" desc="Manage your personal details" />

            <div className="space-y-4">
              <div className="profile-field">
                <label className="profile-field-label">Full Name</label>
                {editing ? (
                  <input
                    id="profile-name-input"
                    className="auth-input"
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    placeholder="Your name"
                    style={{ paddingLeft: "1rem" }}
                  />
                ) : (
                  <div className="profile-field-value">{user?.name || "—"}</div>
                )}
              </div>

              <div className="profile-field">
                <label className="profile-field-label">Email Address</label>
                {editing ? (
                  <div className="auth-input-wrap">
                    <Mail className="auth-input-icon" />
                    <input
                      id="profile-email-input"
                      type="email"
                      className="auth-input"
                      value={editEmail}
                      onChange={e => setEditEmail(e.target.value)}
                      placeholder="your@email.com"
                    />
                  </div>
                ) : (
                  <div className="profile-field-value">{user?.email || "—"}</div>
                )}
              </div>

              <div className="profile-field">
                <label className="profile-field-label">Account Type</label>
                <div className="profile-field-value flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-blue-400" />
                  Research / Demo Account
                </div>
              </div>

              <div className="profile-field">
                <label className="profile-field-label">User ID</label>
                <div className="profile-field-value font-mono text-xs text-gray-500">
                  ssfc-{(user?.email || "demo").replace(/[^a-z0-9]/gi, "").slice(0, 8).toLowerCase()}-001
                </div>
              </div>
            </div>
          </div>

          {/* Password */}
          <div className="glass-card p-6">
            <SectionHeader icon={Lock} title="Security" desc="Manage your password and security settings" />

            <button
              id="change-password-toggle"
              onClick={() => setShowPwSection(v => !v)}
              className="flex items-center justify-between w-full p-4 rounded-xl transition-all hover:bg-white/[0.03]"
              style={{ border: "1px solid rgba(255,255,255,0.05)" }}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center">
                  <Lock className="w-4 h-4 text-gray-400" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-medium text-white">Change Password</p>
                  <p className="text-[11px] text-gray-500">Update your account password</p>
                </div>
              </div>
              <ChevronRight className={`w-4 h-4 text-gray-600 transition-transform ${showPwSection ? "rotate-90" : ""}`} />
            </button>

            {showPwSection && (
              <div className="mt-4 space-y-3 animate-fade-in">
                <div className="profile-field">
                  <label className="profile-field-label">New Password</label>
                  <div className="auth-input-wrap">
                    <Lock className="auth-input-icon" />
                    <input
                      id="profile-new-password"
                      type={showNewPw ? "text" : "password"}
                      className="auth-input pr-11"
                      value={newPw}
                      onChange={e => setNewPw(e.target.value)}
                      placeholder="Min. 6 characters"
                    />
                    <button type="button" onClick={() => setShowNewPw(v => !v)} className="auth-eye-btn" tabIndex={-1}>
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button className="btn-primary text-sm w-full justify-center py-2.5">
                  <Save className="w-4 h-4" />
                  Update Password
                </button>
              </div>
            )}

            {/* Security info row */}
            <div className="mt-4 flex items-center gap-3 p-3 rounded-xl"
              style={{ background: "rgba(16,185,129,0.05)", border: "1px solid rgba(16,185,129,0.10)" }}>
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <p className="text-[11px] text-gray-400">
                Session data is stored locally. No credentials are sent to external servers.
              </p>
            </div>
          </div>

          {/* Preferences */}
          <div className="glass-card p-6">
            <SectionHeader icon={Bell} title="Notifications & Alerts" desc="Configure what alerts you receive" />

            <div className="space-y-1">
              {[
                { key: "emailAlerts",    label: "Email Alerts",        sub: "Receive prediction summaries", icon: Mail },
                { key: "hftAlerts",      label: "HFT Bot Alerts",      sub: "Notify on algo front-running", icon: Bot },
                { key: "ultimatumAlerts",label: "Ultimatum Alerts",    sub: "If/Then geopolitical triggers", icon: Shield },
                { key: "autoRefresh",    label: "Auto-refresh Data",   sub: "Poll live data every 30s", icon: Zap },
              ].map(({ key, label, sub, icon: Icon }) => (
                <div key={key} className="profile-pref-row">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-white/[0.04] flex items-center justify-center flex-shrink-0">
                      <Icon className="w-3.5 h-3.5 text-gray-500" />
                    </div>
                    <div>
                      <p className="text-sm text-white font-medium">{label}</p>
                      <p className="text-[10px] text-gray-600">{sub}</p>
                    </div>
                  </div>
                  <Toggle id={`pref-${key}`} checked={prefs[key]} onChange={() => togglePref(key)} />
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-6">
            <SectionHeader icon={Palette} title="Display Preferences" desc="Customize your dashboard experience" />

            <div className="space-y-1">
              {[
                { key: "darkMode",      label: "Dark Mode",          sub: "Always-on dark theme",       icon: Palette },
                { key: "compactView",   label: "Compact View",       sub: "Reduce card padding & gaps",  icon: Layers },
                { key: "showConfidence",label: "Show CFI Scores",    sub: "Display confidence fusion index", icon: Target },
                { key: "showShap",      label: "Show SHAP Details",  sub: "Feature importance breakdown", icon: BarChart3 },
              ].map(({ key, label, sub, icon: Icon }) => (
                <div key={key} className="profile-pref-row">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-white/[0.04] flex items-center justify-center flex-shrink-0">
                      <Icon className="w-3.5 h-3.5 text-gray-500" />
                    </div>
                    <div>
                      <p className="text-sm text-white font-medium">{label}</p>
                      <p className="text-[10px] text-gray-600">{sub}</p>
                    </div>
                  </div>
                  <Toggle id={`pref-${key}`} checked={prefs[key]} onChange={() => togglePref(key)} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT — Activity + Badges ── */}
        <div className="space-y-6">

          {/* Recent Activity */}
          <div className="glass-card p-6">
            <SectionHeader icon={Clock} title="Recent Activity" desc="Your latest predictions" />

            <div className="space-y-2">
              {ACTIVITY.map(({ label, time, icon: Icon, color, delta }) => (
                <div key={label} className="profile-activity-row">
                  <div className="profile-activity-icon" style={{ background: color + "15", border: `1px solid ${color}20` }}>
                    <Icon className="w-3.5 h-3.5" style={{ color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-white font-medium truncate">{label}</p>
                    <p className="text-[10px] text-gray-600">{time}</p>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-gray-500 flex-shrink-0">{delta}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Badges */}
          <div className="glass-card p-6">
            <SectionHeader icon={Award} title="Achievements" desc="Your earned badges" />

            <div className="grid grid-cols-3 gap-3">
              {BADGES.map(({ icon: Icon, label, color, earned }) => (
                <div
                  key={label}
                  className="profile-badge-cell"
                  title={label}
                  style={{ opacity: earned ? 1 : 0.35 }}
                >
                  <div className="profile-badge-icon" style={{
                    background: earned ? color + "15" : "rgba(255,255,255,0.03)",
                    border: `1px solid ${earned ? color + "30" : "rgba(255,255,255,0.06)"}`,
                    boxShadow: earned ? `0 0 16px ${color}20` : "none"
                  }}>
                    <Icon className="w-5 h-5" style={{ color: earned ? color : "#4b5563" }} />
                  </div>
                  <p className="text-[10px] text-gray-500 text-center leading-tight mt-1.5">{label}</p>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-gray-600 text-center mt-4">
              {BADGES.filter(b => b.earned).length} / {BADGES.length} earned
            </p>
          </div>

          {/* Danger zone */}
          <div className="glass-card p-6" style={{ borderColor: "rgba(239,68,68,0.12)" }}>
            <SectionHeader icon={Shield} title="Account Actions" desc="Session and account management" />

            <button
              id="profile-logout-btn"
              onClick={handleLogout}
              className="flex items-center gap-3 w-full px-4 py-3 rounded-xl transition-all text-sm font-medium text-red-400 hover:text-red-300"
              style={{ background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)" }}
            >
              <LogOut className="w-4 h-4" />
              Sign Out of SSFC
            </button>

            <p className="text-[10px] text-gray-600 mt-3 leading-relaxed">
              This will clear your local session. Your preferences are stored in the browser and will be reset.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
