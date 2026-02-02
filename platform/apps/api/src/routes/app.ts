import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import path from "node:path";

import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { evaluateCertificateEligibility, scoreSubmission, type ActivityResult, type SubmissionPayload } from "@aipf/core";

import type { AppContext } from "../context.js";
import { requireActiveEntitlement, requireAuth } from "../auth/middleware.js";
import { certificates as certificatesTable, courseProgress, activitySubmissions } from "../db/schema.js";
import { generateCertificatePdf } from "../certificates/generator.js";

const submissionBodySchema = z.object({
  payload: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("quiz"),
      answers: z.record(z.coerce.number().int().min(0))
    }),
    z.object({
      kind: z.literal("reflection"),
      text: z.string()
    }),
    z.object({
      kind: z.literal("checklist"),
      checkedItemIds: z.array(z.string())
    }),
    z.object({
      kind: z.literal("upload"),
      fileKey: z.string(),
      originalFilename: z.string()
    })
  ])
});

function addUnique(list: string[], value: string): string[] {
  if (list.includes(value)) return list;
  return [...list, value];
}

export function registerAppRoutes(app: FastifyInstance, ctx: AppContext) {
  app.get("/app/courses", { preHandler: requireAuth(ctx) }, async (request) => {
    return { courses: ctx.content.catalog.courses, user: request.user };
  });

  app.get(
    "/app/courses/:slug",
    { preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)] },
    async (request, reply) => {
      const slug = (request.params as { slug: string }).slug;
      const course = ctx.content.getCourseBySlug(slug);
      if (!course) return reply.code(404).send({ error: "not_found" });
      return course;
    }
  );

  app.get(
    "/app/courses/:slug/progress",
    { preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)] },
    async (request, reply) => {
      const slug = (request.params as { slug: string }).slug;
      const course = ctx.content.getCourseBySlug(slug);
      if (!course) return reply.code(404).send({ error: "not_found" });

      const progressRow = await ctx.db
        .select({ completedActivityIds: courseProgress.completedActivityIds, updatedAt: courseProgress.updatedAt })
        .from(courseProgress)
        .where(and(eq(courseProgress.userId, request.user!.id), eq(courseProgress.courseId, course.id), eq(courseProgress.courseVersion, course.version)))
        .limit(1);

      const submissions = await ctx.db
        .select({
          activityId: activitySubmissions.activityId,
          submittedAt: activitySubmissions.submittedAt,
          updatedAt: activitySubmissions.updatedAt,
          scorePercent: activitySubmissions.scorePercent,
          passed: activitySubmissions.passed
        })
        .from(activitySubmissions)
        .where(and(eq(activitySubmissions.userId, request.user!.id), eq(activitySubmissions.courseId, course.id), eq(activitySubmissions.courseVersion, course.version)));

      return {
        courseId: course.id,
        courseVersion: course.version,
        progress: progressRow[0] ?? { completedActivityIds: [], updatedAt: null },
        submissions
      };
    }
  );

  app.post(
    "/app/courses/:slug/activities/:activityId/submission",
    { preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)] },
    async (request, reply) => {
      const slug = (request.params as { slug: string }).slug;
      const activityId = (request.params as { activityId: string }).activityId;
      const body = submissionBodySchema.parse(request.body);

      const course = ctx.content.getCourseBySlug(slug);
      if (!course) return reply.code(404).send({ error: "not_found" });

      const activity = course.modules.flatMap((m) => m.activities).find((a) => a.id === activityId);
      if (!activity) return reply.code(404).send({ error: "activity_not_found" });

      const payload = body.payload as SubmissionPayload;
      const scored = scoreSubmission(activity, payload);

      await ctx.db
        .insert(activitySubmissions)
        .values({
          userId: request.user!.id,
          courseId: course.id,
          courseVersion: course.version,
          activityId: activity.id,
          payload: payload as unknown as Record<string, unknown>,
          score: scored as unknown as Record<string, unknown>,
          scorePercent: scored.scorePercent,
          passed: scored.passed,
          submittedAt: new Date(),
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: [activitySubmissions.userId, activitySubmissions.courseId, activitySubmissions.courseVersion, activitySubmissions.activityId],
          set: {
            payload: payload as unknown as Record<string, unknown>,
            score: scored as unknown as Record<string, unknown>,
            scorePercent: scored.scorePercent,
            passed: scored.passed,
            updatedAt: new Date()
          }
        });

      const existing = await ctx.db
        .select({ completedActivityIds: courseProgress.completedActivityIds })
        .from(courseProgress)
        .where(and(eq(courseProgress.userId, request.user!.id), eq(courseProgress.courseId, course.id), eq(courseProgress.courseVersion, course.version)))
        .limit(1);

      const nextCompleted = addUnique(existing[0]?.completedActivityIds ?? [], activity.id);

      await ctx.db
        .insert(courseProgress)
        .values({
          userId: request.user!.id,
          courseId: course.id,
          courseVersion: course.version,
          completedActivityIds: nextCompleted,
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: [courseProgress.userId, courseProgress.courseId, courseProgress.courseVersion],
          set: { completedActivityIds: nextCompleted, updatedAt: new Date() }
        });

      return {
        activityId: activity.id,
        score: scored,
        progress: { completedActivityIds: nextCompleted }
      };
    }
  );

  app.get(
    "/app/courses/:slug/certificate",
    { preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)] },
    async (request, reply) => {
      const slug = (request.params as { slug: string }).slug;
      const course = ctx.content.getCourseBySlug(slug);
      if (!course) return reply.code(404).send({ error: "not_found" });

      const rows = await ctx.db
        .select({
          id: certificatesTable.id,
          issuedAt: certificatesTable.issuedAt
        })
        .from(certificatesTable)
        .where(and(eq(certificatesTable.userId, request.user!.id), eq(certificatesTable.courseId, course.id), eq(certificatesTable.courseVersion, course.version)))
        .limit(1);

      const cert = rows[0] ?? null;
      return { certificate: cert };
    }
  );

  app.post(
    "/app/courses/:slug/certificate",
    { preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)] },
    async (request, reply) => {
      const slug = (request.params as { slug: string }).slug;
      const course = ctx.content.getCourseBySlug(slug);
      if (!course) return reply.code(404).send({ error: "not_found" });

      const existing = await ctx.db
        .select({
          id: certificatesTable.id,
          issuedAt: certificatesTable.issuedAt
        })
        .from(certificatesTable)
        .where(and(eq(certificatesTable.userId, request.user!.id), eq(certificatesTable.courseId, course.id), eq(certificatesTable.courseVersion, course.version)))
        .limit(1);

      if (existing[0]) return { certificate: existing[0] };

      const submissions = await ctx.db
        .select({
          activityId: activitySubmissions.activityId,
          passed: activitySubmissions.passed,
          scorePercent: activitySubmissions.scorePercent
        })
        .from(activitySubmissions)
        .where(and(eq(activitySubmissions.userId, request.user!.id), eq(activitySubmissions.courseId, course.id), eq(activitySubmissions.courseVersion, course.version)));

      const subByActivity = new Map<string, { passed: boolean; scorePercent: number }>();
      for (const s of submissions) subByActivity.set(s.activityId, { passed: s.passed, scorePercent: s.scorePercent });

      const results: ActivityResult[] = course.modules.flatMap((m) =>
        m.activities.map((a) => {
          const s = subByActivity.get(a.id);
          return { activityId: a.id, submitted: Boolean(s), passed: s?.passed ?? false, scorePercent: s?.scorePercent ?? 0 };
        })
      );

      const eligibility = evaluateCertificateEligibility(course, results);
      if (!eligibility.eligible) {
        return reply.code(400).send({ error: "not_eligible", eligibility });
      }

      const certificateId = randomUUID();
      const fileName = `${certificateId}.pdf`;
      await generateCertificatePdf({
        outputDir: ctx.certStorageDir,
        fileName,
        courseTitle: course.title,
        recipientLabel: request.user!.email,
        issuedAt: new Date()
      });

      const inserted = await ctx.db
        .insert(certificatesTable)
        .values({
          id: certificateId,
          userId: request.user!.id,
          courseId: course.id,
          courseVersion: course.version,
          issuedAt: new Date(),
          pdfPath: fileName,
          eligibility: eligibility as unknown as Record<string, unknown>
        })
        .returning({ id: certificatesTable.id, issuedAt: certificatesTable.issuedAt });

      return { certificate: inserted[0] };
    }
  );

  app.get(
    "/app/certificates/:certificateId/download",
    { preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)] },
    async (request, reply) => {
      const certificateId = (request.params as { certificateId: string }).certificateId;
      const rows = await ctx.db
        .select({ pdfPath: certificatesTable.pdfPath })
        .from(certificatesTable)
        .where(and(eq(certificatesTable.id, certificateId), eq(certificatesTable.userId, request.user!.id)))
        .limit(1);

      const cert = rows[0];
      if (!cert) return reply.code(404).send({ error: "not_found" });

      const absPath = path.join(ctx.certStorageDir, cert.pdfPath);
      reply.header("Content-Type", "application/pdf");
      reply.header("Content-Disposition", `inline; filename=\"${cert.pdfPath}\"`);
      return reply.send(createReadStream(absPath));
    }
  );
}
