import React, { createContext, useContext, useState, useCallback } from "react";

const AuthContext = createContext(null);

const USER_KEY = "ssfc_auth_user_v1";
const LEGACY_USER_KEY = "ssfc_auth_user";
const PREFS_KEY = "ssfc_user_prefs_v1";

export const DEFAULT_PREFERENCES = {
  emailAlerts: true,
  hftAlerts: true,
  ultimatumAlerts: true,
  compactView: false,
  autoRefresh: true,
  showConfidence: true,
  showShap: true,
};

function computeInitials(nameOrEmail) {
  const cleaned = (nameOrEmail || "").trim();
  if (!cleaned) return "T";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

function loadUser() {
  try {
    const raw = localStorage.getItem(USER_KEY) || localStorage.getItem(LEGACY_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.email) return null;
    localStorage.setItem(USER_KEY, JSON.stringify(parsed));
    return parsed;
  } catch {
    return null;
  }
}

function loadPreferences() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PREFERENCES, ...(parsed && typeof parsed === "object" ? parsed : {}) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadUser);
  const [preferences, setPreferences] = useState(loadPreferences);

  const persistUser = useCallback((nextUser) => {
    if (nextUser) {
      localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    } else {
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(LEGACY_USER_KEY);
    }
    setUser(nextUser);
  }, []);

  const login = useCallback((email, password) => {
    const cleanEmail = (email || "").trim();
    if (!cleanEmail || !password) throw new Error("Email and password are required.");
    const name = cleanEmail.split("@")[0].replace(/[^a-zA-Z0-9 ]/g, " ").trim() || "Trader";
    const sessionUser = {
      email: cleanEmail,
      name,
      initials: computeInitials(name),
      loginAt: new Date().toISOString(),
    };
    persistUser(sessionUser);
    return sessionUser;
  }, [persistUser]);

  const signup = useCallback((name, email, password) => {
    const cleanName = (name || "").trim();
    const cleanEmail = (email || "").trim();
    if (!cleanName || !cleanEmail || !password) throw new Error("All fields are required.");
    if (password.length < 6) throw new Error("Password must be at least 6 characters.");
    const sessionUser = {
      email: cleanEmail,
      name: cleanName,
      initials: computeInitials(cleanName),
      loginAt: new Date().toISOString(),
    };
    persistUser(sessionUser);
    return sessionUser;
  }, [persistUser]);

  const updateProfile = useCallback(({ name, email }) => {
    const cleanName = (name || "").trim();
    const cleanEmail = (email || "").trim();
    if (!cleanName) throw new Error("Display name is required.");
    if (!cleanEmail || !cleanEmail.includes("@")) throw new Error("Valid email address is required.");

    setUser((prev) => {
      const next = {
        ...(prev || {}),
        name: cleanName,
        email: cleanEmail,
        initials: computeInitials(cleanName),
        loginAt: prev?.loginAt || new Date().toISOString(),
      };
      localStorage.setItem(USER_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const updatePreferences = useCallback((updater) => {
    setPreferences((prev) => {
      const patch = typeof updater === "function" ? updater(prev) : updater;
      const next = { ...prev, ...patch };
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const resetPreferences = useCallback(() => {
    localStorage.setItem(PREFS_KEY, JSON.stringify(DEFAULT_PREFERENCES));
    setPreferences(DEFAULT_PREFERENCES);
  }, []);

  const logout = useCallback(() => {
    persistUser(null);
  }, [persistUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        preferences,
        login,
        signup,
        logout,
        updateProfile,
        updatePreferences,
        resetPreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
