import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff, UserPlus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Card, CardBody } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Field, Input } from "../components/ui/Input";
import { ErrorBanner } from "../components/ui/StatusState";

export default function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  };

  const handleSubmit = (e) => {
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
            Create your research profile.
          </h1>

          <ul className="space-y-3 text-sm text-neutral-400">
            <li>• Multi-horizon 1h, 4h, and 24h equity forecasts</li>
            <li>• Live market watchlists and sector risk tables</li>
            <li>• What-If geopolitical scenario simulator</li>
          </ul>
        </div>

        <Card>
          <CardBody className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-neutral-100">Create account</h2>
              <p className="text-sm text-neutral-400 mt-1">Start a local research session</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <Field id="signup-name" label="Full name" errorText="Please enter your name.">
                <Input
                  id="signup-name"
                  type="text"
                  name="name"
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  required
                  value={form.name}
                  onChange={handleChange}
                />
              </Field>

              <Field
                id="signup-email"
                label="Email address"
                hint="Format: you@example.com"
                errorText="Please enter a valid email address."
              >
                <Input
                  id="signup-email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  value={form.email}
                  onChange={handleChange}
                  aria-describedby="signup-email-hint"
                />
              </Field>

              <Field
                id="signup-password"
                label="Password"
                hint="At least 6 characters"
                errorText="Password must be at least 6 characters."
              >
                <div className="relative">
                  <Input
                    id="signup-password"
                    type={showPass ? "text" : "password"}
                    name="password"
                    autoComplete="new-password"
                    placeholder="Minimum 6 characters"
                    required
                    minLength={6}
                    hasTrailing
                    value={form.password}
                    onChange={handleChange}
                    aria-describedby="signup-password-hint"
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

              <Field
                id="signup-confirm"
                label="Confirm password"
                errorText="Please re-enter your password."
              >
                <Input
                  id="signup-confirm"
                  type={showPass ? "text" : "password"}
                  name="confirm"
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  required
                  minLength={6}
                  value={form.confirm}
                  onChange={handleChange}
                />
              </Field>

              <ErrorBanner title="Registration error" message={error} />

              <Button id="signup-submit" type="submit" disabled={loading} className="w-full">
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                {loading ? "Creating account..." : "Create account"}
              </Button>
            </form>

            <p className="text-sm text-neutral-400 text-center pt-2 border-t border-neutral-800">
              Already have an account?{" "}
              <Link to="/login" className="text-blue-400 hover:text-blue-300 font-medium">
                Sign in
              </Link>
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
