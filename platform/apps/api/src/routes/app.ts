import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import path from "node:path";

import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import {
  evaluateCertificateEligibility,
  scoreSubmission,
  type ActivityResult,
  type ModeActivitySubmissionPayload,
  type SubmissionPayload
} from "@aipf/core";

import type { AppContext } from "../context.js";
import { requireActiveEntitlement, requireAuth } from "../auth/middleware.js";
import { certificates as certificatesTable, courseProgress, activitySubmissions } from "../db/schema.js";
import { generateCertificatePdf } from "../certificates/generator.js";
import { applyPromptAnalysisToModeScore, getHybridModePromptAnalysis } from "../services/mode-prompt-analysis.js";
import { getSpiralChatReply } from "../services/spiral-chat.js";
import { persistSubmissionAndProgress } from "../services/submission-progress.js";

const modeKeySchema = z.enum(["thought_partner", "tutor", "evaluator", "tool", "simulator"]);
const modeAnswerSchema = z.enum(["thought_partner", "tutor", "evaluator", "tool", "simulator", "skip"]);
const modeActivityPayloadSchema = z.object({
  kind: z.literal("mode_activity"),
  topic: z.string().max(200),
  promptMode: modeKeySchema,
  prompt: z.string().trim().min(1).max(4000),
  scenarioAnswers: z
    .record(z.string().max(64), modeAnswerSchema)
    .refine((value) => Object.keys(value).length <= 20, { message: "too_many_scenario_answers" }),
  answerLog: z
    .array(
      z.object({
        scenarioId: z.string().max(64),
        selectedMode: modeAnswerSchema,
        locked: z.boolean(),
        at: z.string().max(64)
      })
    )
    .max(100)
    .optional()
});

const submissionBodySchema = z.object({
  payload: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("quiz"),
      answers: z
        .record(z.string().max(64), z.coerce.number().int().min(0).max(50))
        .refine((value) => Object.keys(value).length <= 200, { message: "too_many_answers" })
    }),
    z.object({
      kind: z.literal("reflection"),
      text: z.string().trim().min(1).max(8000)
    }),
    z.object({
      kind: z.literal("checklist"),
      checkedItemIds: z.array(z.string().max(64)).max(200)
    }),
    z.object({
      kind: z.literal("upload"),
      fileKey: z.string().max(512),
      originalFilename: z.string().max(512)
    }),
    modeActivityPayloadSchema
  ])
});
const modePromptAnalysisBodySchema = z.object({
  payload: modeActivityPayloadSchema,
  attemptNumber: z.coerce.number().int().min(1).max(20).optional()
});
const spiralChatBodySchema = z.object({
  lane: z.enum(["guided", "self_directed"]),
  task: z.string().trim().min(3).max(500),
  planModel: z.string().trim().min(1).max(120),
  planMode: modeKeySchema,
  starterPrompt: z.string().trim().min(1).max(4000),
  expectedResult: z.string().trim().min(1).max(1200),
  ethicsChecklist: z.array(z.string().trim().min(1).max(160)).max(12),
  conversation: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(4000)
      })
    )
    .max(24),
  prompt: z.string().trim().min(1).max(4000)
});

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

function extractPromptScore(score: Record<string, unknown>): number | null {
  const details = asObject(score.details);
  if (!details) return null;
  return asNumber(details.promptScore);
}

function extractScenarioBreakdown(score: Record<string, unknown>): Array<{ scenarioId: string; correct: boolean }> {
  const details = asObject(score.details);
  if (!details) return [];
  const raw = details.scenarioBreakdown;
  if (!Array.isArray(raw)) return [];

  const parsed: Array<{ scenarioId: string; correct: boolean }> = [];
  for (const item of raw) {
    const row = asObject(item);
    if (!row) continue;
    if (typeof row.scenarioId !== "string") continue;
    if (typeof row.correct !== "boolean") continue;
    parsed.push({ scenarioId: row.scenarioId, correct: row.correct });
  }
  return parsed;
}

function validateModeActivityPayload(
  payload: ModeActivitySubmissionPayload,
  scenarios: Array<{ id: string }>
): "invalid_scenario_id" | "invalid_answer_log_scenario_id" | "exactly_one_scenario_required" | "prompt_mode_mismatch" | null {
  const scenarioIds = new Set(scenarios.map((scenario) => scenario.id));
  const answerEntries = Object.entries(payload.scenarioAnswers ?? {});
  for (const [scenarioId] of answerEntries) {
    if (!scenarioIds.has(scenarioId)) return "invalid_scenario_id";
  }

  const answeredEntries = answerEntries.filter(([, selectedMode]) => selectedMode && selectedMode !== "skip");
  if (answeredEntries.length !== 1) return "exactly_one_scenario_required";

  const selectedMode = answeredEntries[0][1];
  if (selectedMode !== payload.promptMode) return "prompt_mode_mismatch";

  for (const row of payload.answerLog ?? []) {
    if (!scenarioIds.has(row.scenarioId)) return "invalid_answer_log_scenario_id";
  }

  return null;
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
    "/app/courses/:slug/activities/:activityId/prompt-analysis",
    {
      preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)],
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } }
    },
    async (request, reply) => {
      if (request.orgAccess?.hasSeatAccess && !request.orgAccess.organization.aiFeaturesEnabled) {
        return reply.code(403).send({ error: "ai_features_disabled" });
      }

      const slug = (request.params as { slug: string }).slug;
      const activityId = (request.params as { activityId: string }).activityId;
      const body = modePromptAnalysisBodySchema.parse(request.body);

      const course = ctx.content.getCourseBySlug(slug);
      if (!course) return reply.code(404).send({ error: "not_found" });

      const activity = course.modules.flatMap((m) => m.activities).find((a) => a.id === activityId);
      if (!activity) return reply.code(404).send({ error: "activity_not_found" });
      if (activity.rubric.kind !== "mode_activity") {
        return reply.code(400).send({ error: "analysis_not_supported_for_activity_type" });
      }

      const payload = body.payload as ModeActivitySubmissionPayload;
      const modePayloadError = validateModeActivityPayload(payload, activity.rubric.scenarios);
      if (modePayloadError) return reply.code(400).send({ error: modePayloadError });
      const localScore = scoreSubmission(activity, payload);
      const hybrid = await getHybridModePromptAnalysis({
        config: ctx.config,
        rubric: activity.rubric,
        payload,
        localScore,
        activityTitle: activity.title,
        activityPrompt: activity.prompt,
        attemptNumber: body.attemptNumber ?? 1
      });

      if (hybrid.llmError && hybrid.llmError !== "openai_disabled") {
        request.log.warn({ activityId: activity.id, reason: hybrid.llmError }, "mode_prompt_analysis_llm_fallback");
      }

      return {
        analysis: hybrid.analysis,
        source: hybrid.source,
        fallback: hybrid.source === "local_fallback"
      };
    }
  );

  app.post(
    "/app/courses/:slug/activities/:activityId/spiral-chat",
    {
      preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)],
      config: { rateLimit: { max: 40, timeWindow: "1 minute" } }
    },
    async (request, reply) => {
      if (request.orgAccess?.hasSeatAccess && !request.orgAccess.organization.aiFeaturesEnabled) {
        return reply.code(403).send({ error: "ai_features_disabled" });
      }

      const slug = (request.params as { slug: string }).slug;
      const activityId = (request.params as { activityId: string }).activityId;
      const body = spiralChatBodySchema.parse(request.body);

      const course = ctx.content.getCourseBySlug(slug);
      if (!course) return reply.code(404).send({ error: "not_found" });

      const activity = course.modules.flatMap((m) => m.activities).find((a) => a.id === activityId);
      if (!activity) return reply.code(404).send({ error: "activity_not_found" });
      if (activity.id !== "spiral_apply_reflection") {
        return reply.code(400).send({ error: "spiral_chat_not_supported_for_activity" });
      }

      const result = await getSpiralChatReply(ctx.config, body);
      if (result.llmError && result.llmError !== "openai_disabled") {
        request.log.warn({ activityId: activity.id, reason: result.llmError }, "spiral_chat_llm_fallback");
      }

      return {
        reply: result.reply,
        source: result.source,
        fallback: result.source === "local_fallback"
      };
    }
  );

  app.post(
    "/app/courses/:slug/activities/:activityId/submission",
    {
      preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)],
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } }
    },
    async (request, reply) => {
      const slug = (request.params as { slug: string }).slug;
      const activityId = (request.params as { activityId: string }).activityId;
      const body = submissionBodySchema.parse(request.body);

      const course = ctx.content.getCourseBySlug(slug);
      if (!course) return reply.code(404).send({ error: "not_found" });

      const activity = course.modules.flatMap((m) => m.activities).find((a) => a.id === activityId);
      if (!activity) return reply.code(404).send({ error: "activity_not_found" });

      const payload = body.payload as SubmissionPayload;
      const aiFeaturesDisabled = Boolean(request.orgAccess?.hasSeatAccess && !request.orgAccess.organization.aiFeaturesEnabled);
      if (activity.rubric.kind === "mode_activity" && payload.kind === "mode_activity") {
        const modePayloadError = validateModeActivityPayload(payload, activity.rubric.scenarios);
        if (modePayloadError) return reply.code(400).send({ error: modePayloadError });
      }
      const localScore = scoreSubmission(activity, payload);
      let scored = localScore;
      if (activity.rubric.kind === "mode_activity" && payload.kind === "mode_activity" && !aiFeaturesDisabled) {
        const hybrid = await getHybridModePromptAnalysis({
          config: ctx.config,
          rubric: activity.rubric,
          payload,
          localScore,
          activityTitle: activity.title,
          activityPrompt: activity.prompt
        });

        scored = applyPromptAnalysisToModeScore({
          baseScore: localScore,
          rubric: activity.rubric,
          analysis: hybrid.analysis,
          source: hybrid.source,
          llmError: hybrid.llmError
        });

        if (hybrid.llmError && hybrid.llmError !== "openai_disabled") {
          request.log.warn({ activityId: activity.id, reason: hybrid.llmError }, "mode_submission_llm_fallback");
        }
      }

      const nextCompleted = await persistSubmissionAndProgress({
        db: ctx.db,
        userId: request.user!.id,
        courseId: course.id,
        courseVersion: course.version,
        activityId: activity.id,
        payload,
        scored
      });

      return {
        activityId: activity.id,
        score: scored,
        progress: { completedActivityIds: nextCompleted }
      };
    }
  );

  app.get(
    "/app/courses/:slug/activities/:activityId/instructor-summary",
    { preHandler: [requireAuth(ctx), requireActiveEntitlement(ctx)] },
    async (request, reply) => {
      const slug = (request.params as { slug: string }).slug;
      const activityId = (request.params as { activityId: string }).activityId;

      const course = ctx.content.getCourseBySlug(slug);
      if (!course) return reply.code(404).send({ error: "not_found" });

      const activity = course.modules.flatMap((m) => m.activities).find((a) => a.id === activityId);
      if (!activity) return reply.code(404).send({ error: "activity_not_found" });
      if (activity.rubric.kind !== "mode_activity") {
        return reply.code(400).send({ error: "summary_not_supported_for_activity_type" });
      }

      const submissions = await ctx.db
        .select({
          userId: activitySubmissions.userId,
          scorePercent: activitySubmissions.scorePercent,
          passed: activitySubmissions.passed,
          score: activitySubmissions.score
        })
        .from(activitySubmissions)
        .where(
          and(
            eq(activitySubmissions.courseId, course.id),
            eq(activitySubmissions.courseVersion, course.version),
            eq(activitySubmissions.activityId, activity.id)
          )
        );

      const participants = submissions.length;
      const passCount = submissions.filter((s) => s.passed).length;
      const passRatePercent = participants === 0 ? 0 : Math.round((passCount / participants) * 100);
      const averageScorePercent =
        participants === 0
          ? 0
          : Math.round(submissions.reduce((sum, row) => sum + row.scorePercent, 0) / participants);

      const promptScores = submissions
        .map((row) => extractPromptScore(row.score))
        .filter((value): value is number => value !== null);
      const averagePromptScore =
        promptScores.length === 0
          ? 0
          : Math.round((promptScores.reduce((sum, value) => sum + value, 0) / promptScores.length) * 10) / 10;

      const missesByScenario = new Map<string, number>();
      const attemptsByScenario = new Map<string, number>();
      for (const scenario of activity.rubric.scenarios) missesByScenario.set(scenario.id, 0);
      for (const scenario of activity.rubric.scenarios) attemptsByScenario.set(scenario.id, 0);

      for (const row of submissions) {
        const scenarioBreakdown = extractScenarioBreakdown(row.score);
        for (const entry of scenarioBreakdown) {
          const attempts = attemptsByScenario.get(entry.scenarioId) ?? 0;
          attemptsByScenario.set(entry.scenarioId, attempts + 1);
          if (entry.correct) continue;
          const current = missesByScenario.get(entry.scenarioId) ?? 0;
          missesByScenario.set(entry.scenarioId, current + 1);
        }
      }

      const scenarioMisses = activity.rubric.scenarios
        .map((scenario) => {
          const misses = missesByScenario.get(scenario.id) ?? 0;
          const attempts = attemptsByScenario.get(scenario.id) ?? 0;
          return {
            scenarioId: scenario.id,
            text: scenario.text,
            misses,
            attempts,
            missRatePercent: attempts === 0 ? 0 : Math.round((misses / attempts) * 100)
          };
        })
        .sort((a, b) => b.misses - a.misses);

      return {
        summary: {
          participants,
          passRatePercent,
          averageScorePercent,
          averagePromptScore,
          scenarioMisses
        }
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
