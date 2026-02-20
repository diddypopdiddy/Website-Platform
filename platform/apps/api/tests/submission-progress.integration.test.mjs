import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { and, eq } from "drizzle-orm";

import { scoreSubmission } from "@aipf/core";

import { loadContentStore } from "../dist/content/store.js";
import { createDb } from "../dist/db/client.js";
import { activitySubmissions, courseProgress, users } from "../dist/db/schema.js";
import { persistSubmissionAndProgress } from "../dist/services/submission-progress.js";

function hasAnyErrorCode(error, codes) {
  if (!error || typeof error !== "object") return false;
  const candidate = error;
  if (typeof candidate.code === "string" && codes.includes(candidate.code)) return true;
  if (Array.isArray(candidate.errors) && candidate.errors.some((child) => hasAnyErrorCode(child, codes))) return true;
  if (candidate.cause && hasAnyErrorCode(candidate.cause, codes)) return true;
  return false;
}

function buildPayloadForActivity(activity) {
  switch (activity.rubric.kind) {
    case "reflection":
      return { kind: "reflection", text: "Rollback test reflection response." };
    case "quiz": {
      const answers = {};
      for (const question of activity.rubric.questions) {
        answers[question.id] = 0;
      }
      return { kind: "quiz", answers };
    }
    case "checklist":
      return { kind: "checklist", checkedItemIds: activity.rubric.requiredItemIds.slice(0, 1) };
    case "upload":
      return { kind: "upload", fileKey: "test-artifact-key", originalFilename: "artifact.txt" };
    case "mode_activity": {
      const scenario = activity.rubric.scenarios[0];
      return {
        kind: "mode_activity",
        topic: "Transaction test topic",
        promptMode: scenario.correctMode,
        prompt: `Evaluate this scenario using ${scenario.correctMode}.`,
        scenarioAnswers: { [scenario.id]: scenario.correctMode }
      };
    }
    default:
      throw new Error("Unsupported activity type for payload builder");
  }
}

test("submission + progress write rolls back when the transaction fails midway", { skip: !process.env.DATABASE_URL }, async (t) => {
  const { db, client } = createDb(process.env.DATABASE_URL);
  const email = `tx-test-${randomUUID()}@example.com`;

  try {
    const insertedUser = await db
      .insert(users)
      .values({
        email,
        passwordHash: "test_hash_not_used"
      })
      .returning({ id: users.id });
    const userId = insertedUser[0].id;

    const content = await loadContentStore();
    const firstCourseSummary = content.catalog.courses[0];
    assert.ok(firstCourseSummary, "expected at least one course in content catalog");
    const course = content.getCourseBySlug(firstCourseSummary.slug);
    assert.ok(course, "expected full course content");

    const activity = course.modules.flatMap((module) => module.activities)[0];
    assert.ok(activity, "expected at least one activity in course");

    const payload = buildPayloadForActivity(activity);
    const scored = scoreSubmission(activity, payload);

    await assert.rejects(
      () =>
        persistSubmissionAndProgress({
          db,
          userId,
          courseId: course.id,
          courseVersion: course.version,
          activityId: activity.id,
          payload,
          scored,
          failAfterSubmissionForTest: true
        }),
      /forced_submission_progress_failure/
    );

    const rolledBackSubmissions = await db
      .select({ id: activitySubmissions.id })
      .from(activitySubmissions)
      .where(
        and(
          eq(activitySubmissions.userId, userId),
          eq(activitySubmissions.courseId, course.id),
          eq(activitySubmissions.courseVersion, course.version),
          eq(activitySubmissions.activityId, activity.id)
        )
      );
    assert.equal(rolledBackSubmissions.length, 0);

    const rolledBackProgress = await db
      .select({ userId: courseProgress.userId })
      .from(courseProgress)
      .where(
        and(eq(courseProgress.userId, userId), eq(courseProgress.courseId, course.id), eq(courseProgress.courseVersion, course.version))
      );
    assert.equal(rolledBackProgress.length, 0);

    const completedIds = await persistSubmissionAndProgress({
      db,
      userId,
      courseId: course.id,
      courseVersion: course.version,
      activityId: activity.id,
      payload,
      scored
    });
    assert.ok(Array.isArray(completedIds));

    const committedSubmissions = await db
      .select({ id: activitySubmissions.id })
      .from(activitySubmissions)
      .where(
        and(
          eq(activitySubmissions.userId, userId),
          eq(activitySubmissions.courseId, course.id),
          eq(activitySubmissions.courseVersion, course.version),
          eq(activitySubmissions.activityId, activity.id)
        )
      );
    assert.equal(committedSubmissions.length, 1);

    await db.delete(users).where(eq(users.id, userId));
  } catch (error) {
    if (hasAnyErrorCode(error, ["EPERM", "ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT"])) {
      t.skip("Database is not reachable from this environment.");
      return;
    }
    throw error;
  } finally {
    await client.end({ timeout: 5 }).catch(() => undefined);
  }
});
