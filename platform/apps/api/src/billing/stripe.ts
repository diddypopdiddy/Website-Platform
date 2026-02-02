import Stripe from "stripe";
import { eq } from "drizzle-orm";

import type { Config } from "../config.js";
import type { Db } from "../db/client.js";
import { entitlements } from "../db/schema.js";

export function createStripe(config: Config): Stripe {
  return new Stripe(config.STRIPE_SECRET_KEY, {
    // Let Stripe SDK pick a safe default; pin if your org requires it.
    apiVersion: "2024-06-20"
  });
}

export async function ensureStripeCustomerId(db: Db, stripe: Stripe, user: { id: string; email: string }): Promise<string> {
  const existing = await db
    .select({ stripeCustomerId: entitlements.stripeCustomerId })
    .from(entitlements)
    .where(eq(entitlements.userId, user.id))
    .limit(1);

  const current = existing[0]?.stripeCustomerId;
  if (current) return current;

  const customer = await stripe.customers.create({
    email: user.email,
    metadata: { userId: user.id }
  });

  await db
    .insert(entitlements)
    .values({
      userId: user.id,
      status: "inactive",
      plan: "pro",
      stripeCustomerId: customer.id,
      updatedAt: new Date()
    })
    .onConflictDoUpdate({
      target: entitlements.userId,
      set: { stripeCustomerId: customer.id, updatedAt: new Date() }
    });

  return customer.id;
}

function entitlementStatusFromSubscription(sub: Stripe.Subscription): "active" | "inactive" {
  // Stripe statuses: https://stripe.com/docs/api/subscriptions/object#subscription_object-status
  if (sub.status === "active" || sub.status === "trialing") return "active";
  return "inactive";
}

export async function upsertEntitlementFromSubscription(
  db: Db,
  params: {
    userId: string;
    customerId: string;
    subscription: Stripe.Subscription;
  }
): Promise<void> {
  const { userId, customerId, subscription } = params;
  const status = entitlementStatusFromSubscription(subscription);
  const currentPeriodEnd = subscription.current_period_end ? new Date(subscription.current_period_end * 1000) : null;

  await db
    .insert(entitlements)
    .values({
      userId,
      status,
      plan: "pro",
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscription.id,
      currentPeriodEnd,
      updatedAt: new Date()
    })
    .onConflictDoUpdate({
      target: entitlements.userId,
      set: {
        status,
        plan: "pro",
        stripeCustomerId: customerId,
        stripeSubscriptionId: subscription.id,
        currentPeriodEnd,
        updatedAt: new Date()
      }
    });
}

async function resolveUserIdForSubscription(db: Db, sub: Stripe.Subscription): Promise<string | null> {
  const metaUserId = sub.metadata?.userId;
  if (metaUserId) return metaUserId;

  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
  if (!customerId) return null;

  const rows = await db
    .select({ userId: entitlements.userId })
    .from(entitlements)
    .where(eq(entitlements.stripeCustomerId, customerId))
    .limit(1);
  return rows[0]?.userId ?? null;
}

export async function handleStripeWebhook(db: Db, stripe: Stripe, config: Config, rawBody: Buffer, signature: string) {
  const event = stripe.webhooks.constructEvent(rawBody, signature, config.STRIPE_WEBHOOK_SECRET);

  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const userId = await resolveUserIdForSubscription(db, sub);
      const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
      if (!userId || !customerId) return;
      await upsertEntitlementFromSubscription(db, { userId, customerId, subscription: sub });
      return;
    }
    case "checkout.session.completed": {
      // Subscription events should follow; this exists for faster entitlement flips when possible.
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = (session.client_reference_id || session.metadata?.userId || null) as string | null;
      const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
      const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
      if (!userId || !customerId || !subscriptionId) return;
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      await upsertEntitlementFromSubscription(db, { userId, customerId, subscription: sub });
      return;
    }
    default:
      return;
  }
}
