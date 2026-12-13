import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, LogOut, RotateCcw, Save } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Card, CardHeader, CardBody } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Field, Input } from "../components/ui/Input";
import { Badge } from "../components/ui/Badge";
import { ErrorBanner } from "../components/ui/StatusState";

function ToggleRow({ id, label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-neutral-800 last:border-b-0">
      <div>
        <p className="text-sm font-medium text-neutral-100">{label}</p>
        <p className="text-xs text-neutral-400 mt-0.5">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-10 h-6 rounded-full p-0.5 transition-colors flex-shrink-0 ${
          checked ? "bg-blue-600" : "bg-neutral-700"
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
            checked ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

export default function ProfilePage() {
  const { user, preferences, updateProfile, updatePreferences, resetPreferences, logout } = useAuth();
  const navigate = useNavigate();

  const [editName, setEditName] = useState(user?.name || "");
  const [editEmail, setEditEmail] = useState(user?.email || "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setEditName(user?.name || "");
    setEditEmail(user?.email || "");
  }, [user?.name, user?.email]);

  const handleSave = (e) => {
    e.preventDefault();
    setError("");
    try {
      updateProfile({ name: editName, email: editEmail });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const joinDate = user?.loginAt
    ? new Date(user.loginAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-100 tracking-tight">Profile & Settings</h1>
        <p className="text-sm text-neutral-400 mt-1">
          Manage your local research session and workspace preferences.
        </p>
      </div>

      {/* Summary header */}
      <Card className="p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center text-base font-semibold text-neutral-100">
            {user?.initials || "T"}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-base font-semibold text-neutral-100">{user?.name || "Trader"}</p>
              <Badge tone="accent">Local Session</Badge>
            </div>
            <p className="text-sm text-neutral-400 mt-0.5">{user?.email}</p>
            <p className="text-xs text-neutral-500 mt-1">Session started {joinDate}</p>
          </div>
        </div>
        <Button id="profile-logout-btn" variant="danger" size="sm" onClick={handleLogout}>
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          Sign out
        </Button>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Account form */}
        <Card>
          <CardHeader title="Account Details" subtitle="Persisted in browser local storage" />
          <CardBody>
            <form onSubmit={handleSave} className="space-y-4">
              <Field id="profile-name-input" label="Display name" errorText="Display name is required.">
                <Input
                  id="profile-name-input"
                  name="name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </Field>
              <Field id="profile-email-input" label="Email address" errorText="Valid email is required.">
                <Input
                  id="profile-email-input"
                  name="email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  required
                />
              </Field>

              <ErrorBanner message={error} />

              {saved && (
                <div className="flex items-center gap-2 text-xs text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Profile saved</span>
                </div>
              )}

              <Button id="save-profile-btn" type="submit" size="sm">
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                Save changes
              </Button>
            </form>
          </CardBody>
        </Card>

        {/* Preferences */}
        <Card>
          <CardHeader
            title="Workspace Preferences"
            subtitle="Saved automatically across reloads"
            action={
              <Button variant="ghost" size="sm" onClick={resetPreferences}>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </Button>
            }
          />
          <CardBody className="py-2">
            <ToggleRow
              id="pref-compactView"
              label="Compact layout"
              description="Reduce vertical page padding"
              checked={Boolean(preferences.compactView)}
              onChange={(v) => updatePreferences({ compactView: v })}
            />
            <ToggleRow
              id="pref-showConfidence"
              label="Show Confidence Fusion Index"
              description="Display the CFI panel in the Intelligence tab"
              checked={Boolean(preferences.showConfidence)}
              onChange={(v) => updatePreferences({ showConfidence: v })}
            />
            <ToggleRow
              id="pref-hftAlerts"
              label="HFT Bot Alerts"
              description="Surface algorithmic volume spike alerts"
              checked={Boolean(preferences.hftAlerts)}
              onChange={(v) => updatePreferences({ hftAlerts: v })}
            />
            <ToggleRow
              id="pref-ultimatumAlerts"
              label="Ultimatum Alerts"
              description="Flag If/Then geopolitical escalation posts"
              checked={Boolean(preferences.ultimatumAlerts)}
              onChange={(v) => updatePreferences({ ultimatumAlerts: v })}
            />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
