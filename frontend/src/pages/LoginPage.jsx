import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Brain, Mail, Lock, Eye, EyeOff, TrendingUp, Shield, Zap, LogIn } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      login(form.email, form.password);
      navigate("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const FEATURES = [
    { icon: Brain,    label: "AI-Powered Predictions",   desc: "XGBoost + 18-feature ML engine" },
    { icon: TrendingUp, label: "Granger Causality",     desc: "Mathematically proven signal links" },
    { icon: Shield,   label: "HFT Bot Detection",       desc: "Algorithm front-running alerts" },
    { icon: Zap,      label: "Real-time Intelligence",  desc: "GDELT + News + Social signals" },
  ];

  return (
    <div className="auth-page">
      {/* Animated background orbs */}
      <div className="auth-orb auth-orb-1" />
      <div className="auth-orb auth-orb-2" />
      <div className="auth-orb auth-orb-3" />

      <div className="auth-split">
        {/* Left pane — brand / features */}
        <div className="auth-brand-pane">
          <div className="auth-brand-inner">
            {/* Logo */}
            <div className="flex items-center gap-3 mb-10">
              <div className="auth-logo-icon">
                <Brain className="w-7 h-7 text-white" />
              </div>
              <div>
                <p className="text-xl font-extrabold gradient-text tracking-tight">SSFC</p>
                <p className="text-[11px] text-gray-500">Social Signal Financial Causality</p>
              </div>
            </div>

            <h1 className="text-3xl font-extrabold text-white leading-tight mb-3">
              Intelligence-grade<br />
              <span className="gradient-text">Stock Prediction</span>
            </h1>
            <p className="text-sm text-gray-400 mb-10 leading-relaxed">
              Nine-layer causal AI pipeline combining NLP, Granger Causality,
              HFT detection and XGBoost ensemble models.
            </p>

            <div className="space-y-4">
              {FEATURES.map(({ icon: Icon, label, desc }) => (
                <div key={label} className="auth-feature-row">
                  <div className="auth-feature-icon">
                    <Icon className="w-4 h-4 text-blue-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{label}</p>
                    <p className="text-[11px] text-gray-500">{desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-10 pt-8 border-t border-white/5">
              <p className="text-[10px] text-gray-600 leading-relaxed">
                Data: yfinance · GDELT · Google News · StockTwits · Reddit<br />
                Not financial advice. For research purposes only.
              </p>
            </div>
          </div>
        </div>

        {/* Right pane — form */}
        <div className="auth-form-pane">
          <div className="auth-card">
            {/* Mobile logo */}
            <div className="flex items-center gap-2 mb-8 md:hidden">
              <div className="auth-logo-icon-sm">
                <Brain className="w-5 h-5 text-white" />
              </div>
              <span className="font-bold gradient-text">SSFC</span>
            </div>

            <div className="mb-8">
              <h2 className="text-2xl font-bold text-white">Welcome back</h2>
              <p className="text-sm text-gray-400 mt-1">Sign in to your SSFC dashboard</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Email */}
              <div className="auth-field-group">
                <label className="auth-label">Email address</label>
                <div className="auth-input-wrap">
                  <Mail className="auth-input-icon" />
                  <input
                    id="login-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    required
                    value={form.email}
                    onChange={handleChange}
                    className="auth-input"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="auth-field-group">
                <label className="auth-label">Password</label>
                <div className="auth-input-wrap">
                  <Lock className="auth-input-icon" />
                  <input
                    id="login-password"
                    type={showPass ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    required
                    value={form.password}
                    onChange={handleChange}
                    className="auth-input pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="auth-eye-btn"
                    tabIndex={-1}
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <div className="auth-error">
                  <span>{error}</span>
                </div>
              )}

              {/* Submit */}
              <button
                id="login-submit"
                type="submit"
                disabled={loading}
                className="btn-primary w-full justify-center py-3 text-sm"
              >
                {loading ? (
                  <span className="spinner-sm" />
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    Sign In
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 text-center">
              <p className="text-sm text-gray-500">
                Don't have an account?{" "}
                <Link to="/signup" className="text-blue-400 hover:text-blue-300 font-semibold transition-colors">
                  Create one
                </Link>
              </p>
            </div>

            {/* Demo hint */}
            <div className="mt-6 p-3 rounded-xl text-center" style={{ background: "rgba(59,130,246,0.06)", border: "1px solid rgba(59,130,246,0.12)" }}>
              <p className="text-[11px] text-gray-500">
                <span className="text-blue-400 font-semibold">Demo:</span> Use any email & password to sign in
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
