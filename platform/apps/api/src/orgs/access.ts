import { and, eq } from "drizzle-orm";

import type { Db } from "../db/client.js";
import { organizationMemberships, organizations } from "../db/schema.js";

export type OrganizationRole = "admin" | "teacher";
export type OrganizationStatus = "active" | "inactive";

export type OrganizationAccess = {
  organization: {
    id: string;
    name: string;
    slug: string;
    status: OrganizationStatus;
    seatLimit: number;
    aiFeaturesEnabled: boolean;
    ownerUserId: string;
  };
  membership: {
    role: OrganizationRole;
    seatAssigned: boolean;
    isOwner: boolean;
  };
  hasSeatAccess: boolean;
};

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function mapOrganizationStatus(value: string): OrganizationStatus {
  return value === "inactive" ? "inactive" : "active";
}

function mapOrganizationRole(value: string): OrganizationRole {
  return value === "admin" ? "admin" : "teacher";
}

function withSeatAccess(access: Omit<OrganizationAccess, "hasSeatAccess">): OrganizationAccess {
  return {
    ...access,
    hasSeatAccess: access.organization.status === "active" && access.membership.seatAssigned
  };
}

export async function listUserOrganizationAccess(db: Db, userId: string): Promise<OrganizationAccess[]> {
  const rows = await db
    .select({
      organizationId: organizations.id,
      organizationName: organizations.name,
      organizationSlug: organizations.slug,
      organizationStatus: organizations.status,
      organizationSeatLimit: organizations.seatLimit,
      organizationAiFeaturesEnabled: organizations.aiFeaturesEnabled,
      organizationOwnerUserId: organizations.ownerUserId,
      membershipRole: organizationMemberships.role,
      membershipSeatAssigned: organizationMemberships.seatAssigned
    })
    .from(organizationMemberships)
    .innerJoin(organizations, eq(organizations.id, organizationMemberships.organizationId))
    .where(eq(organizationMemberships.userId, userId));

  const mapped = rows.map((row) =>
    withSeatAccess({
      organization: {
        id: row.organizationId,
        name: row.organizationName,
        slug: row.organizationSlug,
        status: mapOrganizationStatus(row.organizationStatus),
        seatLimit: row.organizationSeatLimit,
        aiFeaturesEnabled: row.organizationAiFeaturesEnabled,
        ownerUserId: row.organizationOwnerUserId
      },
      membership: {
        role: mapOrganizationRole(row.membershipRole),
        seatAssigned: row.membershipSeatAssigned,
        isOwner: row.organizationOwnerUserId === userId
      }
    })
  );

  mapped.sort((a, b) => {
    if (a.membership.role !== b.membership.role) return a.membership.role === "admin" ? -1 : 1;
    if (a.hasSeatAccess !== b.hasSeatAccess) return a.hasSeatAccess ? -1 : 1;
    return 0;
  });

  return mapped;
}

export async function getPrimaryOrganizationAccess(db: Db, userId: string): Promise<OrganizationAccess | null> {
  const all = await listUserOrganizationAccess(db, userId);
  return all[0] ?? null;
}

export async function getOrganizationAccessForUser(
  db: Db,
  params: { organizationId: string; userId: string }
): Promise<OrganizationAccess | null> {
  const rows = await db
    .select({
      organizationId: organizations.id,
      organizationName: organizations.name,
      organizationSlug: organizations.slug,
      organizationStatus: organizations.status,
      organizationSeatLimit: organizations.seatLimit,
      organizationAiFeaturesEnabled: organizations.aiFeaturesEnabled,
      organizationOwnerUserId: organizations.ownerUserId,
      membershipRole: organizationMemberships.role,
      membershipSeatAssigned: organizationMemberships.seatAssigned
    })
    .from(organizationMemberships)
    .innerJoin(organizations, eq(organizations.id, organizationMemberships.organizationId))
    .where(and(eq(organizationMemberships.organizationId, params.organizationId), eq(organizationMemberships.userId, params.userId)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  return withSeatAccess({
    organization: {
      id: row.organizationId,
      name: row.organizationName,
      slug: row.organizationSlug,
      status: mapOrganizationStatus(row.organizationStatus),
      seatLimit: row.organizationSeatLimit,
      aiFeaturesEnabled: row.organizationAiFeaturesEnabled,
      ownerUserId: row.organizationOwnerUserId
    },
    membership: {
      role: mapOrganizationRole(row.membershipRole),
      seatAssigned: row.membershipSeatAssigned,
      isOwner: row.organizationOwnerUserId === params.userId
    }
  });
}
