import "dotenv/config";

import { eq } from "drizzle-orm";

import { createDb } from "../src/db/client.js";
import { entitlements, users } from "../src/db/schema.js";

function usage(): never {
  // eslint-disable-next-line no-console
  console.error("Usage: npm run grant:entitlement -w @aipf/api -- --email you@example.com [--days 30]");
  process.exit(2);
}

function getArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  const value = process.argv[idx + 1];
  if (!value || value.startsWith("--")) return null;
  return value;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const emailArg = getArg("--email");
if (!emailArg) usage();
const daysArg = getArg("--days");
const days = daysArg ? Number(daysArg) : 30;
if (!Number.isFinite(days) || days <= 0) usage();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  // eslint-disable-next-line no-console
  console.error("Missing DATABASE_URL in env (copy apps/api/.env.example -> apps/api/.env).");
  process.exit(1);
}

const { db, client } = createDb(databaseUrl);
const email = normalizeEmail(emailArg);

try {
  const found = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.email, email)).limit(1);
  if (found.length === 0) {
    // eslint-disable-next-line no-console
    console.error(`No user found for email: ${email}`);
    process.exit(1);
  }

  const userId = found[0].id;
  const currentPeriodEnd = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  await db
    .insert(entitlements)
    .values({
      userId,
      status: "active",
      plan: "pro",
      currentPeriodEnd,
      updatedAt: new Date()
    })
    .onConflictDoUpdate({
      target: entitlements.userId,
      set: {
        status: "active",
        plan: "pro",
        currentPeriodEnd,
        updatedAt: new Date()
      }
    });

  // eslint-disable-next-line no-console
  console.log(`Granted active entitlement to ${email} until ${currentPeriodEnd.toISOString()}`);
} finally {
  await client.end({ timeout: 5 });
}

