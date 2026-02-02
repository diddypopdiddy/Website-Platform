import type { FastifyReply, FastifyRequest } from "fastify";

import type { AppContext } from "../context.js";
import { getEntitlement, isEntitlementActive } from "../billing/entitlements.js";
import { getSessionUser } from "./sessions.js";

export function requireAuth(ctx: AppContext) {
  return async function authPreHandler(request: FastifyRequest, reply: FastifyReply) {
    const token = request.cookies?.[ctx.config.SESSION_COOKIE_NAME];
    if (!token) {
      return reply.code(401).send({ error: "unauthorized" });
    }

    const user = await getSessionUser(ctx.db, ctx.config, token);
    if (!user) {
      return reply.code(401).send({ error: "unauthorized" });
    }

    request.user = user;
  };
}

export function requireActiveEntitlement(ctx: AppContext) {
  return async function entitlementPreHandler(request: FastifyRequest, reply: FastifyReply) {
    if (!request.user) return reply.code(401).send({ error: "unauthorized" });

    const entitlement = await getEntitlement(ctx.db, request.user.id);
    if (!isEntitlementActive(entitlement)) {
      return reply.code(402).send({ error: "payment_required" });
    }
  };
}

