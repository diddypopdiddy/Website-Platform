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

export type OrganizationAccess = {
  organization: {
    id: string;
    name: string;
    slug: string;
    status: "active" | "inactive";
    seatLimit: number;
    aiFeaturesEnabled: boolean;
    ownerUserId: string;
  };
  membership: {
    role: "admin" | "teacher";
    seatAssigned: boolean;
    isOwner: boolean;
  };
  hasSeatAccess: boolean;
};

type AuthContextValue = {
  user: User | null;
  entitlement: Entitlement | null;
  orgAccess: OrganizationAccess | null;
  loading: boolean;
  entitled: boolean;
  hasDistrictAccess: boolean;
  aiFeaturesEnabled: boolean;
  refresh: () => Promise<void>;
  signup: (params: { email: string; password: string }) => Promise<void>;
  login: (params: { email: string; password: string }) => Promise<void>;
  demoLogin: () => Promise<void>;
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
  const [orgAccess, setOrgAccess] = useState<OrganizationAccess | null>(null);
  const [loading, setLoading] = useState(true);

  const applyPayload = (payload: {
    user: User;
    entitlement: Entitlement | null;
    orgAccess?: OrganizationAccess | null;
    courseAccess?: boolean;
  }) => {
    setUser(payload.user);
    setEntitlement(payload.entitlement);
    setOrgAccess(payload.orgAccess ?? null);
  };

  const refresh = async () => {
    try {
      const res = await apiJson<{
        user: User;
        entitlement: Entitlement | null;
        orgAccess?: OrganizationAccess | null;
        courseAccess?: boolean;
      }>("/api/auth/me");
      applyPayload(res);
    } catch {
      setUser(null);
      setEntitlement(null);
      setOrgAccess(null);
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
      orgAccess,
      loading,
      entitled: isEntitled(entitlement) || Boolean(orgAccess?.hasSeatAccess),
      hasDistrictAccess: Boolean(orgAccess?.hasSeatAccess),
      aiFeaturesEnabled: orgAccess?.hasSeatAccess ? orgAccess.organization.aiFeaturesEnabled : true,
      refresh,
      signup: async ({ email, password }) => {
        const res = await apiJson<{
          user: User;
          entitlement: Entitlement | null;
          orgAccess?: OrganizationAccess | null;
          courseAccess?: boolean;
        }>("/api/auth/signup", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        applyPayload(res);
      },
      login: async ({ email, password }) => {
        const res = await apiJson<{
          user: User;
          entitlement: Entitlement | null;
          orgAccess?: OrganizationAccess | null;
          courseAccess?: boolean;
        }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        applyPayload(res);
      },
      demoLogin: async () => {
        const res = await apiJson<{
          user: User;
          entitlement: Entitlement | null;
          orgAccess?: OrganizationAccess | null;
          courseAccess?: boolean;
        }>("/api/auth/demo-login", {
          method: "POST"
        });
        applyPayload(res);
      },
      logout: async () => {
        try {
          await apiJson<{ ok: true }>("/api/auth/logout", { method: "POST" });
        } catch {
          // Local sign-out should still work if the server request fails.
        }
        setUser(null);
        setEntitlement(null);
        setOrgAccess(null);
      }
    }),
    [user, entitlement, orgAccess, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
