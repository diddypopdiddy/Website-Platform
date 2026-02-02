import { eq } from "drizzle-orm";

import type { Db } from "../db/client.js";
import { entitlements } from "../db/schema.js";

export type EntitlementStatus = "active" | "inactive";

export type Entitlement = {
  status: EntitlementStatus;
  plan: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: Date | null;
};

export function isEntitlementActive(e: Entitlement | null): boolean {
  if (!e) return false;
  if (e.status !== "active") return false;
  if (e.currentPeriodEnd && e.currentPeriodEnd.getTime() < Date.now()) return false;
  return true;
}

export async function getEntitlement(db: Db, userId: string): Promise<Entitlement | null> {
  const rows = await db
    .select({
      status: entitlements.status,
      plan: entitlements.plan,
      stripeCustomerId: entitlements.stripeCustomerId,
      stripeSubscriptionId: entitlements.stripeSubscriptionId,
      currentPeriodEnd: entitlements.currentPeriodEnd
    })
    .from(entitlements)
    .where(eq(entitlements.userId, userId))
    .limit(1);

  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    status: row.status as EntitlementStatus,
    plan: row.plan,
    stripeCustomerId: row.stripeCustomerId ?? null,
    stripeSubscriptionId: row.stripeSubscriptionId ?? null,
    currentPeriodEnd: row.currentPeriodEnd ?? null
  };
}
