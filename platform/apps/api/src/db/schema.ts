import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    emailUnique: uniqueIndex("users_email_unique").on(t.email)
  })
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true })
  },
  (t) => ({
    tokenHashUnique: uniqueIndex("sessions_token_hash_unique").on(t.tokenHash),
    userIdIdx: index("sessions_user_id_idx").on(t.userId)
  })
);

export const entitlements = pgTable(
  "entitlements",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull(), // "active" | "inactive"
    plan: text("plan").notNull(), // e.g. "pro"
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    stripeCustomerIdUnique: uniqueIndex("entitlements_stripe_customer_id_unique").on(t.stripeCustomerId),
    stripeSubscriptionIdUnique: uniqueIndex("entitlements_stripe_subscription_id_unique").on(t.stripeSubscriptionId)
  })
);

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    status: text("status").notNull().default("active"), // "active" | "inactive"
    seatLimit: integer("seat_limit").notNull().default(1),
    aiFeaturesEnabled: boolean("ai_features_enabled").notNull().default(true),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    slugUnique: uniqueIndex("organizations_slug_unique").on(t.slug),
    ownerUserIdIdx: index("organizations_owner_user_id_idx").on(t.ownerUserId)
  })
);

export const organizationMemberships = pgTable(
  "organization_memberships",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // "admin" | "teacher"
    seatAssigned: boolean("seat_assigned").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    pk: primaryKey({ columns: [t.organizationId, t.userId], name: "organization_memberships_pk" }),
    userIdIdx: index("organization_memberships_user_id_idx").on(t.userId),
    orgIdIdx: index("organization_memberships_org_id_idx").on(t.organizationId)
  })
);

export const organizationInvites = pgTable(
  "organization_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").notNull(), // "admin" | "teacher"
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    tokenHashUnique: uniqueIndex("organization_invites_token_hash_unique").on(t.tokenHash),
    orgIdIdx: index("organization_invites_org_id_idx").on(t.organizationId),
    emailIdx: index("organization_invites_email_idx").on(t.email)
  })
);

export const courseProgress = pgTable(
  "course_progress",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: text("course_id").notNull(),
    courseVersion: text("course_version").notNull(),
    completedActivityIds: jsonb("completed_activity_ids").$type<string[]>().notNull().default([]),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    pk: primaryKey({ columns: [t.userId, t.courseId, t.courseVersion], name: "course_progress_pk" }),
    userIdIdx: index("course_progress_user_id_idx").on(t.userId)
  })
);

export const activitySubmissions = pgTable(
  "activity_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: text("course_id").notNull(),
    courseVersion: text("course_version").notNull(),
    activityId: text("activity_id").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    score: jsonb("score").$type<Record<string, unknown>>().notNull(),
    scorePercent: integer("score_percent").notNull(),
    passed: boolean("passed").notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    latestUnique: uniqueIndex("activity_submissions_user_course_activity_unique").on(
      t.userId,
      t.courseId,
      t.courseVersion,
      t.activityId
    )
  })
);

export const certificates = pgTable(
  "certificates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: text("course_id").notNull(),
    courseVersion: text("course_version").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    pdfPath: text("pdf_path").notNull(),
    eligibility: jsonb("eligibility").$type<Record<string, unknown>>().notNull()
  },
  (t) => ({
    userCourseUnique: uniqueIndex("certificates_user_course_unique").on(t.userId, t.courseId, t.courseVersion)
  })
);
