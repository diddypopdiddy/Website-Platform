import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

import { apiJson } from "./api";

export type User = { id: string; email: string };

export type Entitlement = {
  status: "active" | "inactive";
  plan: string;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  currentPeriodEnd?: string | null;
};

type AuthContextValue = {
  user: User | null;
  entitlement: Entitlement | null;
  loading: boolean;
  entitled: boolean;
  refresh: () => Promise<void>;
  signup: (params: { email: string; password: string }) => Promise<void>;
  login: (params: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function isEntitled(entitlement: Entitlement | null): boolean {
  if (!entitlement) return false;
  if (entitlement.status !== "active") return false;
  if (entitlement.currentPeriodEnd) {
    const end = Date.parse(entitlement.currentPeriodEnd);
    if (Number.isFinite(end) && end < Date.now()) return false;
  }
  return true;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const res = await apiJson<{ user: User; entitlement: Entitlement | null }>("/api/auth/me");
      setUser(res.user);
      setEntitlement(res.entitlement);
    } catch (err: any) {
      if (err?.status === 401) {
        setUser(null);
        setEntitlement(null);
      } else {
        throw err;
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      entitlement,
      loading,
      entitled: isEntitled(entitlement),
      refresh,
      signup: async ({ email, password }) => {
        const res = await apiJson<{ user: User; entitlement: Entitlement | null }>("/api/auth/signup", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        setUser(res.user);
        setEntitlement(res.entitlement);
      },
      login: async ({ email, password }) => {
        const res = await apiJson<{ user: User; entitlement: Entitlement | null }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        setUser(res.user);
        setEntitlement(res.entitlement);
      },
      logout: async () => {
        await apiJson<{ ok: true }>("/api/auth/logout", { method: "POST" });
        setUser(null);
        setEntitlement(null);
      }
    }),
    [user, entitlement, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

