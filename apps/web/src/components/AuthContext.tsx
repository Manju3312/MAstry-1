"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, type AuthUser, getStoredToken, setStoredToken } from "@/lib/api";
import { realtimeClient } from "@/lib/realtime";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  setAuthSession: (token: string, user: AuthUser) => void;
  refreshUser: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const res = await apiFetch<{ authenticated: boolean; user: AuthUser | null }>("/auth/session");
      if (res.authenticated && res.user) {
        setUser(res.user);
        return res.user;
      }
      setStoredToken(null);
      setUser(null);
      return null;
    } catch {
      setStoredToken(null);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const token = getStoredToken();
      try {
        const res = await apiFetch<{ authenticated: boolean; user: AuthUser | null }>("/auth/session");
        if (!active) return;
        if (res.authenticated && res.user) {
          setUser(res.user);
        } else {
          if (token) setStoredToken(null);
          setUser(null);
        }
      } catch {
        if (token) setStoredToken(null);
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const setAuthSession = useCallback((token: string, nextUser: AuthUser) => {
    setStoredToken(token);
    setUser(nextUser);
    realtimeClient.refreshAuth();
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // clear local state even if backend unreachable
    }
    try {
      const { getSupabaseClient } = await import("@/lib/supabase");
      await getSupabaseClient()?.auth.signOut();
    } catch {
      // ignore Supabase sign-out errors
    }
    setStoredToken(null);
    setUser(null);
    realtimeClient.refreshAuth();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, setAuthSession, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
