import type { FastifyInstance, FastifyReply } from "fastify";
import { eq } from "drizzle-orm";
import { z } from "zod";

import type { AppContext } from "../context.js";
import { hashPassword, verifyPassword } from "../auth/passwords.js";
import { createSession, revokeSession } from "../auth/sessions.js";
import { requireAuth } from "../auth/middleware.js";
import { getEntitlement, isEntitlementActive } from "../billing/entitlements.js";
import { entitlements, users } from "../db/schema.js";
import { getPrimaryOrganizationAccess, normalizeEmail } from "../orgs/access.js";

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200)
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200)
});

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

async function buildAuthPayload(ctx: AppContext, user: { id: string; email: string }) {
  const entitlement = await getEntitlement(ctx.db, user.id);
  const orgAccess = await getPrimaryOrganizationAccess(ctx.db, user.id);
  const courseAccess = isEntitlementActive(entitlement) || Boolean(orgAccess?.hasSeatAccess);
  return { user, entitlement, orgAccess, courseAccess };
}

export function registerAuthRoutes(app: FastifyInstance, ctx: AppContext) {
  if (ctx.config.NODE_ENV === "development") {
    app.post("/auth/demo-login", async (_, reply) => {
      const demoEmail = "demo@local.aipf";
      const existing = await ctx.db
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(eq(users.email, demoEmail))
        .limit(1);

      let demoUser = existing[0];
      if (!demoUser) {
        const passwordHash = await hashPassword("demo-only-not-for-real-auth");
        const inserted = await ctx.db
          .insert(users)
          .values({ email: demoEmail, passwordHash })
          .returning({ id: users.id, email: users.email });
        demoUser = inserted[0];
      }

      await ctx.db
        .insert(entitlements)
        .values({
          userId: demoUser.id,
          status: "active",
          plan: "pro",
          currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: entitlements.userId,
          set: {
            status: "active",
            plan: "pro",
            currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
            updatedAt: new Date()
          }
        });

      const session = await createSession(ctx.db, ctx.config, demoUser.id);
      setSessionCookie(ctx, reply, session);

      const payload = await buildAuthPayload(ctx, { id: demoUser.id, email: demoUser.email });
      return reply.send(payload);
    });
  }

  app.post("/auth/signup", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (request, reply) => {
    const body = signupSchema.parse(request.body);
    const email = normalizeEmail(body.email);

    const existing = await ctx.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) return reply.code(409).send({ error: "email_in_use" });

    const passwordHash = await hashPassword(body.password);
    const inserted = await ctx.db
      .insert(users)
      .values({ email, passwordHash })
      .onConflictDoNothing()
      .returning({ id: users.id, email: users.email });
    if (inserted.length === 0) return reply.code(409).send({ error: "email_in_use" });

    const user = inserted[0];
    await ctx.db
      .insert(entitlements)
      .values({ userId: user.id, status: "inactive", plan: "pro", updatedAt: new Date() })
      .onConflictDoNothing();

    const session = await createSession(ctx.db, ctx.config, user.id);
    setSessionCookie(ctx, reply, session);

    const payload = await buildAuthPayload(ctx, user);
    return reply.send(payload);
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

    const payload = await buildAuthPayload(ctx, { id: user.id, email: user.email });
    return reply.send(payload);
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
    return buildAuthPayload(ctx, request.user!);
  });
}
