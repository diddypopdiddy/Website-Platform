import type { ActivityId, CourseContent } from "./content-types.js";

export type ActivityResult = {
  activityId: ActivityId;
  // True means the submission met the activity's rubric.
  passed: boolean;
  // 0..100 (rubric-specific). Null when unscored/unsubmitted.
  scorePercent: number;
  // True means the user submitted something for the activity.
  submitted: boolean;
};

export type CertificateEligibility = {
  eligible: boolean;
  completionPercent: number;
  averageScore: number;
  missingRequiredActivityIds: ActivityId[];
  reasons: string[];
};

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function evaluateCertificateEligibility(course: CourseContent, results: ActivityResult[]): CertificateEligibility {
  const totalActivities = course.modules.reduce((acc, m) => acc + m.activities.length, 0);
  const byId = new Map<ActivityId, ActivityResult>();
  for (const r of results) byId.set(r.activityId, r);

  let submittedCount = 0;
  const scores: number[] = [];
  for (const module of course.modules) {
    for (const activity of module.activities) {
      const r = byId.get(activity.id);
      if (r?.submitted) submittedCount += 1;
      if (r?.submitted) scores.push(r.scorePercent);
    }
  }

  const completionPercent = totalActivities === 0 ? 0 : clampPercent((submittedCount / totalActivities) * 100);
  const averageScore = scores.length === 0 ? 0 : clampPercent(scores.reduce((a, b) => a + b, 0) / scores.length);

  const missingRequiredActivityIds: ActivityId[] = [];
  for (const requiredId of course.certificateRequirements.requiredActivityIds) {
    const r = byId.get(requiredId);
    if (!r || !r.passed) missingRequiredActivityIds.push(requiredId);
  }

  const reasons: string[] = [];
  if (completionPercent < course.certificateRequirements.minCompletionPercent) {
    reasons.push("completion_below_minimum");
  }
  if (averageScore < course.certificateRequirements.minAverageScore) {
    reasons.push("average_score_below_minimum");
  }
  if (missingRequiredActivityIds.length > 0) {
    reasons.push("required_activities_not_passed");
  }

  return {
    eligible: reasons.length === 0,
    completionPercent,
    averageScore,
    missingRequiredActivityIds,
    reasons
  };
}

