import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Card, CardBody } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Field, Input } from "../components/ui/Input";
import { ErrorBanner } from "../components/ui/StatusState";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  };

  const handleSubmit = (e) => {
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

  return (
    <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
        <div className="hidden md:block space-y-6 pr-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white">
              G
            </div>
            <div>
              <p className="text-base font-semibold text-neutral-100">GVC Intelligence</p>
              <p className="text-xs text-neutral-400">Social Signal Financial Causality</p>
            </div>
          </div>

          <h1 className="text-3xl font-semibold text-neutral-100 tracking-tight leading-snug">
            Causal market intelligence across news, sentiment, and price action.
          </h1>

          <ul className="space-y-3 text-sm text-neutral-400">
            <li>• 36-feature v7 XGBoost, RandomForest, and LightGBM ensemble</li>
            <li>• Toda-Yamamoto Granger causality and SHAP attributions</li>
            <li>• HFT bot anomaly detection and sector impact simulation</li>
          </ul>
        </div>

        <Card>
          <CardBody className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-neutral-100">Sign in</h2>
              <p className="text-sm text-neutral-400 mt-1">
                Access your local research workspace
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <Field
                id="login-email"
                label="Email address"
                hint="Format: you@example.com"
                errorText="Please enter a valid email address."
              >
                <Input
                  id="login-email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  value={form.email}
                  onChange={handleChange}
                  aria-describedby="login-email-hint"
                />
              </Field>

              <Field
                id="login-password"
                label="Password"
                errorText="Password is required."
              >
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPass ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Enter password"
                    required
                    hasTrailing
                    value={form.password}
                    onChange={handleChange}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-200"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </Field>

              <ErrorBanner title="Sign in failed" message={error} />

              <Button id="login-submit" type="submit" disabled={loading} className="w-full">
                <LogIn className="w-4 h-4" aria-hidden="true" />
                {loading ? "Signing in..." : "Sign in"}
              </Button>
            </form>

            <div className="text-center space-y-2 pt-2 border-t border-neutral-800">
              <p className="text-sm text-neutral-400">
                No account yet?{" "}
                <Link to="/signup" className="text-blue-400 hover:text-blue-300 font-medium">
                  Create local session
                </Link>
              </p>
              <p className="text-xs text-neutral-500">
                Demo mode stores your session locally in this browser.
              </p>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
