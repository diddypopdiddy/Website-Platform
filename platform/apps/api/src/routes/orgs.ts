import { createHmac, randomBytes } from "node:crypto";

import type { FastifyInstance, FastifyReply } from "fastify";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";

import type { AppContext } from "../context.js";
import { requireAuth } from "../auth/middleware.js";
import { organizationInvites, organizationMemberships, organizations, users } from "../db/schema.js";
import { getOrganizationAccessForUser, listUserOrganizationAccess, normalizeEmail, type OrganizationRole } from "../orgs/access.js";

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  seatLimit: z.coerce.number().int().min(1).max(2000).optional()
});

const inviteRoleSchema = z.enum(["admin", "teacher"]);

const createInviteSchema = z.object({
  email: z.string().email(),
  role: inviteRoleSchema.default("teacher"),
  expiresInDays: z.coerce.number().int().min(1).max(30).default(7)
});

const setSeatSchema = z.object({
  seatAssigned: z.coerce.boolean()
});

const aiFeatureToggleSchema = z.object({
  enabled: z.coerce.boolean()
});

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "")
    .slice(0, 60);
}

function hashInviteToken(pepper: string, token: string): string {
  return createHmac("sha256", pepper).update(token).digest("hex");
}

function createInviteToken(): string {
  return randomBytes(24).toString("base64url");
}

async function resolveUniqueSlug(ctx: AppContext, name: string): Promise<string> {
  const base = slugify(name) || "district";
  let candidate = base;
  let attempt = 0;

  while (attempt < 10) {
    const rows = await ctx.db.select({ id: organizations.id }).from(organizations).where(eq(organizations.slug, candidate)).limit(1);
    if (rows.length === 0) return candidate;
    attempt += 1;
    const suffix = randomBytes(2).toString("hex");
    candidate = `${base}-${suffix}`.slice(0, 60);
  }

  return `${base}-${randomBytes(4).toString("hex")}`.slice(0, 60);
}

async function requireOrgAdmin(ctx: AppContext, reply: FastifyReply, params: { organizationId: string; userId: string }) {
  const access = await getOrganizationAccessForUser(ctx.db, params);
  if (!access) {
    reply.code(404).send({ error: "organization_not_found" });
    return null;
  }
  if (access.membership.role !== "admin") {
    reply.code(403).send({ error: "forbidden" });
    return null;
  }
  return access;
}

async function getAssignedSeatCount(ctx: AppContext, organizationId: string): Promise<number> {
  const rows = await ctx.db
    .select({ userId: organizationMemberships.userId })
    .from(organizationMemberships)
    .where(and(eq(organizationMemberships.organizationId, organizationId), eq(organizationMemberships.seatAssigned, true)));
  return rows.length;
}

function addDays(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function normalizeRole(role: string): OrganizationRole {
  return role === "admin" ? "admin" : "teacher";
}

export function registerOrganizationRoutes(app: FastifyInstance, ctx: AppContext) {
  app.get("/orgs/me", { preHandler: requireAuth(ctx) }, async (request) => {
    const memberships = await listUserOrganizationAccess(ctx.db, request.user!.id);
    return {
      memberships,
      primaryMembership: memberships[0] ?? null
    };
  });

  app.post("/orgs", { preHandler: requireAuth(ctx) }, async (request) => {
    const body = createOrganizationSchema.parse(request.body);
    const slug = await resolveUniqueSlug(ctx, body.name);
    const seatLimit = body.seatLimit ?? 25;

    const inserted = await ctx.db
      .insert(organizations)
      .values({
        name: body.name,
        slug,
        status: "active",
        seatLimit,
        aiFeaturesEnabled: true,
        ownerUserId: request.user!.id,
        createdAt: new Date(),
        updatedAt: new Date()
      })
      .returning({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        status: organizations.status,
        seatLimit: organizations.seatLimit,
        aiFeaturesEnabled: organizations.aiFeaturesEnabled,
        ownerUserId: organizations.ownerUserId
      });

    const organization = inserted[0];

    await ctx.db.insert(organizationMemberships).values({
      organizationId: organization.id,
      userId: request.user!.id,
      role: "admin",
      seatAssigned: true,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    return {
      organization: {
        ...organization,
        status: organization.status === "inactive" ? "inactive" : "active"
      },
      membership: {
        role: "admin" as const,
        seatAssigned: true,
        isOwner: true
      }
    };
  });

  app.get("/orgs/:orgId/admin/dashboard", { preHandler: requireAuth(ctx) }, async (request, reply) => {
    const orgId = (request.params as { orgId: string }).orgId;
    const access = await requireOrgAdmin(ctx, reply, { organizationId: orgId, userId: request.user!.id });
    if (!access) return;

    const memberRows = await ctx.db
      .select({
        userId: organizationMemberships.userId,
        role: organizationMemberships.role,
        seatAssigned: organizationMemberships.seatAssigned,
        createdAt: organizationMemberships.createdAt,
        email: users.email
      })
      .from(organizationMemberships)
      .innerJoin(users, eq(users.id, organizationMemberships.userId))
      .where(eq(organizationMemberships.organizationId, orgId));

    const inviteRows = await ctx.db
      .select({
        id: organizationInvites.id,
        email: organizationInvites.email,
        role: organizationInvites.role,
        expiresAt: organizationInvites.expiresAt,
        createdAt: organizationInvites.createdAt
      })
      .from(organizationInvites)
      .where(
        and(
          eq(organizationInvites.organizationId, orgId),
          isNull(organizationInvites.acceptedAt),
          isNull(organizationInvites.revokedAt)
        )
      );

    const seatsAssigned = memberRows.filter((member) => member.seatAssigned).length;

    return {
      organization: access.organization,
      seatUsage: {
        assigned: seatsAssigned,
        limit: access.organization.seatLimit,
        available: Math.max(0, access.organization.seatLimit - seatsAssigned)
      },
      members: memberRows.map((member) => ({
        userId: member.userId,
        email: member.email,
        role: normalizeRole(member.role),
        seatAssigned: member.seatAssigned,
        createdAt: member.createdAt,
        isOwner: member.userId === access.organization.ownerUserId
      })),
      invites: inviteRows.map((invite) => ({
        id: invite.id,
        email: invite.email,
        role: normalizeRole(invite.role),
        expiresAt: invite.expiresAt,
        createdAt: invite.createdAt,
        expired: invite.expiresAt.getTime() < Date.now()
      }))
    };
  });

  app.post("/orgs/:orgId/admin/invites", { preHandler: requireAuth(ctx) }, async (request, reply) => {
    const orgId = (request.params as { orgId: string }).orgId;
    const body = createInviteSchema.parse(request.body);
    const access = await requireOrgAdmin(ctx, reply, { organizationId: orgId, userId: request.user!.id });
    if (!access) return;

    const email = normalizeEmail(body.email);

    const existingPending = await ctx.db
      .select({ id: organizationInvites.id })
      .from(organizationInvites)
      .where(
        and(
          eq(organizationInvites.organizationId, orgId),
          eq(organizationInvites.email, email),
          isNull(organizationInvites.acceptedAt),
          isNull(organizationInvites.revokedAt),
          gt(organizationInvites.expiresAt, new Date())
        )
      )
      .limit(1);
    if (existingPending[0]) return reply.code(409).send({ error: "invite_already_exists" });

    const token = createInviteToken();
    const tokenHash = hashInviteToken(ctx.config.SESSION_TOKEN_PEPPER, token);
    const expiresAt = addDays(body.expiresInDays);

    const inserted = await ctx.db
      .insert(organizationInvites)
      .values({
        organizationId: orgId,
        email,
        role: body.role,
        tokenHash,
        expiresAt,
        createdByUserId: request.user!.id,
        createdAt: new Date()
      })
      .returning({
        id: organizationInvites.id,
        email: organizationInvites.email,
        role: organizationInvites.role,
        expiresAt: organizationInvites.expiresAt
      });

    const invite = inserted[0];

    return {
      invite: {
        id: invite.id,
        email: invite.email,
        role: normalizeRole(invite.role),
        expiresAt: invite.expiresAt,
        acceptUrl: `${ctx.config.WEB_ORIGIN.replace(/\/$/, "")}/invite/${token}`
      }
    };
  });

  app.get("/orgs/invites/:token", async (request, reply) => {
    const token = (request.params as { token: string }).token;
    const tokenHash = hashInviteToken(ctx.config.SESSION_TOKEN_PEPPER, token);

    const rows = await ctx.db
      .select({
        id: organizationInvites.id,
        email: organizationInvites.email,
        role: organizationInvites.role,
        expiresAt: organizationInvites.expiresAt,
        acceptedAt: organizationInvites.acceptedAt,
        revokedAt: organizationInvites.revokedAt,
        organizationId: organizations.id,
        organizationName: organizations.name,
        organizationSlug: organizations.slug
      })
      .from(organizationInvites)
      .innerJoin(organizations, eq(organizations.id, organizationInvites.organizationId))
      .where(eq(organizationInvites.tokenHash, tokenHash))
      .limit(1);

    const invite = rows[0];
    if (!invite) return reply.code(404).send({ error: "invite_not_found" });

    const now = Date.now();
    const status = invite.revokedAt
      ? "revoked"
      : invite.acceptedAt
        ? "accepted"
        : invite.expiresAt.getTime() < now
          ? "expired"
          : "pending";

    return {
      invite: {
        organizationId: invite.organizationId,
        organizationName: invite.organizationName,
        organizationSlug: invite.organizationSlug,
        email: invite.email,
        role: normalizeRole(invite.role),
        expiresAt: invite.expiresAt,
        status
      }
    };
  });

  app.post("/orgs/invites/:token/accept", { preHandler: requireAuth(ctx) }, async (request, reply) => {
    const token = (request.params as { token: string }).token;
    const tokenHash = hashInviteToken(ctx.config.SESSION_TOKEN_PEPPER, token);
    const now = new Date();

    const rows = await ctx.db
      .select({
        inviteId: organizationInvites.id,
        organizationId: organizationInvites.organizationId,
        email: organizationInvites.email,
        role: organizationInvites.role,
        expiresAt: organizationInvites.expiresAt,
        acceptedAt: organizationInvites.acceptedAt,
        revokedAt: organizationInvites.revokedAt,
        organizationName: organizations.name,
        organizationSlug: organizations.slug,
        organizationSeatLimit: organizations.seatLimit
      })
      .from(organizationInvites)
      .innerJoin(organizations, eq(organizations.id, organizationInvites.organizationId))
      .where(eq(organizationInvites.tokenHash, tokenHash))
      .limit(1);

    const invite = rows[0];
    if (!invite) return reply.code(404).send({ error: "invite_not_found" });
    if (invite.revokedAt) return reply.code(400).send({ error: "invite_revoked" });
    if (invite.acceptedAt) return reply.code(400).send({ error: "invite_already_accepted" });
    if (invite.expiresAt.getTime() < now.getTime()) return reply.code(400).send({ error: "invite_expired" });

    if (normalizeEmail(request.user!.email) !== normalizeEmail(invite.email)) {
      return reply.code(403).send({ error: "invite_email_mismatch" });
    }

    const existingMembershipRows = await ctx.db
      .select({
        role: organizationMemberships.role,
        seatAssigned: organizationMemberships.seatAssigned
      })
      .from(organizationMemberships)
      .where(and(eq(organizationMemberships.organizationId, invite.organizationId), eq(organizationMemberships.userId, request.user!.id)))
      .limit(1);

    const existingMembership = existingMembershipRows[0] ?? null;
    const needsSeat = !existingMembership || !existingMembership.seatAssigned;
    if (needsSeat) {
      const assigned = await getAssignedSeatCount(ctx, invite.organizationId);
      if (assigned >= invite.organizationSeatLimit) {
        return reply.code(409).send({ error: "seat_limit_reached" });
      }
    }

    const nextRole = existingMembership?.role === "admin" ? "admin" : invite.role;

    await ctx.db
      .insert(organizationMemberships)
      .values({
        organizationId: invite.organizationId,
        userId: request.user!.id,
        role: nextRole,
        seatAssigned: true,
        createdAt: new Date(),
        updatedAt: new Date()
      })
      .onConflictDoUpdate({
        target: [organizationMemberships.organizationId, organizationMemberships.userId],
        set: {
          role: nextRole,
          seatAssigned: true,
          updatedAt: new Date()
        }
      });

    await ctx.db
      .update(organizationInvites)
      .set({ acceptedAt: now })
      .where(eq(organizationInvites.id, invite.inviteId));

    return {
      ok: true,
      organization: {
        id: invite.organizationId,
        name: invite.organizationName,
        slug: invite.organizationSlug
      }
    };
  });

  app.post("/orgs/:orgId/admin/members/:userId/seat", { preHandler: requireAuth(ctx) }, async (request, reply) => {
    const { orgId, userId } = request.params as { orgId: string; userId: string };
    const body = setSeatSchema.parse(request.body);
    const access = await requireOrgAdmin(ctx, reply, { organizationId: orgId, userId: request.user!.id });
    if (!access) return;

    const memberRows = await ctx.db
      .select({
        role: organizationMemberships.role,
        seatAssigned: organizationMemberships.seatAssigned
      })
      .from(organizationMemberships)
      .where(and(eq(organizationMemberships.organizationId, orgId), eq(organizationMemberships.userId, userId)))
      .limit(1);
    const member = memberRows[0];
    if (!member) return reply.code(404).send({ error: "member_not_found" });

    const memberRole = normalizeRole(member.role);
    if (!body.seatAssigned && memberRole === "admin") {
      return reply.code(400).send({ error: "cannot_unassign_admin_seat" });
    }

    const needsSeat = body.seatAssigned && !member.seatAssigned;
    if (needsSeat) {
      const assigned = await getAssignedSeatCount(ctx, orgId);
      if (assigned >= access.organization.seatLimit) return reply.code(409).send({ error: "seat_limit_reached" });
    }

    await ctx.db
      .update(organizationMemberships)
      .set({ seatAssigned: body.seatAssigned, updatedAt: new Date() })
      .where(and(eq(organizationMemberships.organizationId, orgId), eq(organizationMemberships.userId, userId)));

    const assignedAfter = await getAssignedSeatCount(ctx, orgId);
    return {
      ok: true,
      seatUsage: {
        assigned: assignedAfter,
        limit: access.organization.seatLimit,
        available: Math.max(0, access.organization.seatLimit - assignedAfter)
      }
    };
  });

  app.post("/orgs/:orgId/admin/settings/ai-features", { preHandler: requireAuth(ctx) }, async (request, reply) => {
    const orgId = (request.params as { orgId: string }).orgId;
    const body = aiFeatureToggleSchema.parse(request.body);
    const access = await requireOrgAdmin(ctx, reply, { organizationId: orgId, userId: request.user!.id });
    if (!access) return;

    const rows = await ctx.db
      .update(organizations)
      .set({ aiFeaturesEnabled: body.enabled, updatedAt: new Date() })
      .where(eq(organizations.id, orgId))
      .returning({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        status: organizations.status,
        seatLimit: organizations.seatLimit,
        aiFeaturesEnabled: organizations.aiFeaturesEnabled,
        ownerUserId: organizations.ownerUserId
      });

    return { organization: rows[0] };
  });
}
