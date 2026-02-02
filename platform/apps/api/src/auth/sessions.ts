import { createHmac, randomBytes } from "node:crypto";

import { and, eq, gt, isNull } from "drizzle-orm";

import type { Config } from "../config.js";
import type { Db } from "../db/client.js";
import { sessions, users } from "../db/schema.js";

export type SessionUser = {
  id: string;
  email: string;
};

const SESSION_TTL_DAYS = 30;

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string, pepper: string): string {
  return createHmac("sha256", pepper).update(token).digest("hex");
}

export async function createSession(db: Db, config: Config, userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token, config.SESSION_TOKEN_PEPPER);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await db.insert(sessions).values({ userId, tokenHash, expiresAt });
  return { token, expiresAt };
}

export async function revokeSession(db: Db, config: Config, token: string): Promise<void> {
  const tokenHash = hashSessionToken(token, config.SESSION_TOKEN_PEPPER);
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
}

export async function getSessionUser(db: Db, config: Config, token: string): Promise<SessionUser | null> {
  const tokenHash = hashSessionToken(token, config.SESSION_TOKEN_PEPPER);
  const now = new Date();

  const rows = await db
    .select({ userId: sessions.userId, email: users.email })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt), gt(sessions.expiresAt, now)))
    .limit(1);

  if (rows.length === 0) return null;
  return { id: rows[0].userId, email: rows[0].email };
}
