import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Brain, User, Mail, Lock, Eye, EyeOff, UserPlus, CheckCircle2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const PERKS = [
  "Full 9-layer AI prediction pipeline",
  "Granger Causality & SHAP analysis",
  "Real-time HFT bot detection",
  "Geo-political market heatmaps",
  "What-If scenario simulator",
  "Historical backtesting engine",
];

export default function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      signup(form.name.trim(), form.email, form.password);
      navigate("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const pwStrength = () => {
    const p = form.password;
    if (!p) return 0;
    let s = 0;
    if (p.length >= 6)  s++;
    if (p.length >= 10) s++;
    if (/[A-Z]/.test(p)) s++;
    if (/[0-9]/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    return Math.min(s, 4);
  };
  const strength = pwStrength();
  const strengthLabel = ["", "Weak", "Fair", "Good", "Strong"][strength];
  const strengthColor = ["", "#ef4444", "#f59e0b", "#3b82f6", "#10b981"][strength];

  return (
    <div className="auth-page">
      <div className="auth-orb auth-orb-1" />
      <div className="auth-orb auth-orb-2" />
      <div className="auth-orb auth-orb-3" />

      <div className="auth-split">
        {/* Left pane — perks */}
        <div className="auth-brand-pane">
          <div className="auth-brand-inner">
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
              Join the future of<br />
              <span className="gradient-text">Market Intelligence</span>
            </h1>
            <p className="text-sm text-gray-400 mb-10 leading-relaxed">
              Get access to our full suite of AI-driven financial analysis tools, free for research and educational use.
            </p>

            <div className="space-y-3">
              {PERKS.map((perk) => (
                <div key={perk} className="flex items-center gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <span className="text-sm text-gray-300">{perk}</span>
                </div>
              ))}
            </div>

            <div className="mt-10 pt-8 border-t border-white/5">
              <p className="text-[10px] text-gray-600">
                Already have an account?{" "}
                <Link to="/login" className="text-blue-400 hover:text-blue-300 transition-colors">
                  Sign in here
                </Link>
              </p>
            </div>
          </div>
        </div>

        {/* Right pane — form */}
        <div className="auth-form-pane">
          <div className="auth-card">
            <div className="flex items-center gap-2 mb-8 md:hidden">
              <div className="auth-logo-icon-sm">
                <Brain className="w-5 h-5 text-white" />
              </div>
              <span className="font-bold gradient-text">SSFC</span>
            </div>

            <div className="mb-8">
              <h2 className="text-2xl font-bold text-white">Create account</h2>
              <p className="text-sm text-gray-400 mt-1">Start your SSFC journey today</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Name */}
              <div className="auth-field-group">
                <label className="auth-label">Full name</label>
                <div className="auth-input-wrap">
                  <User className="auth-input-icon" />
                  <input
                    id="signup-name"
                    type="text"
                    name="name"
                    placeholder="Arjun Sharma"
                    required
                    value={form.name}
                    onChange={handleChange}
                    className="auth-input"
                  />
                </div>
              </div>

              {/* Email */}
              <div className="auth-field-group">
                <label className="auth-label">Email address</label>
                <div className="auth-input-wrap">
                  <Mail className="auth-input-icon" />
                  <input
                    id="signup-email"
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
                    id="signup-password"
                    type={showPass ? "text" : "password"}
                    name="password"
                    placeholder="Min. 6 characters"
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
                {/* Strength bar */}
                {form.password && (
                  <div className="mt-2">
                    <div className="flex gap-1 mb-1">
                      {[1,2,3,4].map((n) => (
                        <div
                          key={n}
                          className="h-1 flex-1 rounded-full transition-all duration-300"
                          style={{ background: strength >= n ? strengthColor : "rgba(255,255,255,0.07)" }}
                        />
                      ))}
                    </div>
                    <p className="text-[10px] font-semibold" style={{ color: strengthColor }}>
                      {strengthLabel}
                    </p>
                  </div>
                )}
              </div>

              {/* Confirm */}
              <div className="auth-field-group">
                <label className="auth-label">Confirm password</label>
                <div className="auth-input-wrap">
                  <Lock className="auth-input-icon" />
                  <input
                    id="signup-confirm"
                    type={showPass ? "text" : "password"}
                    name="confirm"
                    placeholder="••••••••"
                    required
                    value={form.confirm}
                    onChange={handleChange}
                    className={`auth-input ${form.confirm && form.confirm !== form.password ? "border-red-500/50" : ""}`}
                  />
                </div>
              </div>

              {/* Error */}
              {error && (
                <div className="auth-error">
                  <span>{error}</span>
                </div>
              )}

              <button
                id="signup-submit"
                type="submit"
                disabled={loading}
                className="btn-primary w-full justify-center py-3 text-sm mt-2"
              >
                {loading ? (
                  <span className="spinner-sm" />
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    Create Account
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 text-center">
              <p className="text-sm text-gray-500">
                Already have an account?{" "}
                <Link to="/login" className="text-blue-400 hover:text-blue-300 font-semibold transition-colors">
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
