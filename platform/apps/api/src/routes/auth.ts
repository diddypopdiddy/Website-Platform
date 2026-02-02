import type { FastifyInstance, FastifyReply } from "fastify";
import { eq } from "drizzle-orm";
import { z } from "zod";

import type { AppContext } from "../context.js";
import { hashPassword, verifyPassword } from "../auth/passwords.js";
import { createSession, revokeSession } from "../auth/sessions.js";
import { requireAuth } from "../auth/middleware.js";
import { getEntitlement } from "../billing/entitlements.js";
import { entitlements, users } from "../db/schema.js";

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200)
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200)
});

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function setSessionCookie(
  ctx: AppContext,
  reply: FastifyReply,
  params: { token: string; expiresAt: Date }
) {
  const options: Parameters<FastifyReply["setCookie"]>[2] = {
    httpOnly: true,
    secure: ctx.config.SECURE_COOKIES,
    sameSite: "lax",
    path: "/",
    expires: params.expiresAt
  };
  if (ctx.config.COOKIE_DOMAIN) options.domain = ctx.config.COOKIE_DOMAIN;
  reply.setCookie(ctx.config.SESSION_COOKIE_NAME, params.token, options);
}

export function registerAuthRoutes(app: FastifyInstance, ctx: AppContext) {
  app.post("/auth/signup", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (request, reply) => {
    const body = signupSchema.parse(request.body);
    const email = normalizeEmail(body.email);

    const existing = await ctx.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) return reply.code(409).send({ error: "email_in_use" });

    const passwordHash = await hashPassword(body.password);
    const inserted = await ctx.db
      .insert(users)
      .values({ email, passwordHash })
      .returning({ id: users.id, email: users.email });

    const user = inserted[0];
    await ctx.db
      .insert(entitlements)
      .values({ userId: user.id, status: "inactive", plan: "pro", updatedAt: new Date() })
      .onConflictDoNothing();

    const session = await createSession(ctx.db, ctx.config, user.id);
    setSessionCookie(ctx, reply, session);

    const entitlement = await getEntitlement(ctx.db, user.id);
    return reply.send({ user, entitlement });
  });

  app.post("/auth/login", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (request, reply) => {
    const body = loginSchema.parse(request.body);
    const email = normalizeEmail(body.email);

    const found = await ctx.db
      .select({ id: users.id, email: users.email, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (found.length === 0) return reply.code(401).send({ error: "invalid_credentials" });
    const user = found[0];

    const ok = await verifyPassword(body.password, user.passwordHash);
    if (!ok) return reply.code(401).send({ error: "invalid_credentials" });

    const session = await createSession(ctx.db, ctx.config, user.id);
    setSessionCookie(ctx, reply, session);

    const entitlement = await getEntitlement(ctx.db, user.id);
    return reply.send({ user: { id: user.id, email: user.email }, entitlement });
  });

  app.post("/auth/logout", { preHandler: requireAuth(ctx) }, async (request, reply) => {
    const token = request.cookies?.[ctx.config.SESSION_COOKIE_NAME];
    if (token) await revokeSession(ctx.db, ctx.config, token);

    const options: Parameters<FastifyReply["clearCookie"]>[1] = { path: "/" };
    if (ctx.config.COOKIE_DOMAIN) options.domain = ctx.config.COOKIE_DOMAIN;
    reply.clearCookie(ctx.config.SESSION_COOKIE_NAME, options);
    return reply.send({ ok: true });
  });

  app.get("/auth/me", { preHandler: requireAuth(ctx) }, async (request) => {
    const entitlement = await getEntitlement(ctx.db, request.user!.id);
    return { user: request.user, entitlement };
  });
}
