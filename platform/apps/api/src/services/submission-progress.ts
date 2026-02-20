import { and, eq } from "drizzle-orm";

import type { ScoreResult, SubmissionPayload } from "@aipf/core";

import type { Db } from "../db/client.js";
import { activitySubmissions, courseProgress } from "../db/schema.js";

function addUnique(list: string[], value: string): string[] {
  if (list.includes(value)) return list;
  return [...list, value];
}

export type PersistSubmissionAndProgressArgs = {
  db: Db;
  userId: string;
  courseId: string;
  courseVersion: string;
  activityId: string;
  payload: SubmissionPayload;
  scored: ScoreResult;
  failAfterSubmissionForTest?: boolean;
};

export async function persistSubmissionAndProgress({
  db,
  userId,
  courseId,
  courseVersion,
  activityId,
  payload,
  scored,
  failAfterSubmissionForTest = false
}: PersistSubmissionAndProgressArgs): Promise<string[]> {
  return db.transaction(async (tx) => {
    await tx
      .insert(activitySubmissions)
      .values({
        userId,
        courseId,
        courseVersion,
        activityId,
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

    if (failAfterSubmissionForTest) {
      throw new Error("forced_submission_progress_failure");
    }

    const existing = await tx
      .select({ completedActivityIds: courseProgress.completedActivityIds })
      .from(courseProgress)
      .where(and(eq(courseProgress.userId, userId), eq(courseProgress.courseId, courseId), eq(courseProgress.courseVersion, courseVersion)))
      .limit(1);

    const completed = existing[0]?.completedActivityIds ?? [];
    const nextCompleted = scored.passed ? addUnique(completed, activityId) : completed.filter((id) => id !== activityId);

    await tx
      .insert(courseProgress)
      .values({
        userId,
        courseId,
        courseVersion,
        completedActivityIds: nextCompleted,
        updatedAt: new Date()
      })
      .onConflictDoUpdate({
        target: [courseProgress.userId, courseProgress.courseId, courseProgress.courseVersion],
        set: { completedActivityIds: nextCompleted, updatedAt: new Date() }
      });

    return nextCompleted;
  });
}
