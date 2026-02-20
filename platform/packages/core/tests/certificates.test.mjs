import assert from "node:assert/strict";
import test from "node:test";

import { evaluateCertificateEligibility } from "../dist/index.js";

const course = {
  id: "course-1",
  slug: "course-1",
  title: "Course",
  description: "Test course",
  version: "v1",
  modules: [
    {
      id: "module-1",
      title: "Module",
      summary: "Summary",
      activities: [
        { id: "a1", type: "quiz", title: "A1", prompt: "", rubric: { kind: "quiz", passingScorePercent: 60, questions: [] } },
        { id: "a2", type: "quiz", title: "A2", prompt: "", rubric: { kind: "quiz", passingScorePercent: 60, questions: [] } },
        { id: "a3", type: "quiz", title: "A3", prompt: "", rubric: { kind: "quiz", passingScorePercent: 60, questions: [] } }
      ]
    }
  ],
  certificateRequirements: {
    minCompletionPercent: 100,
    minAverageScore: 70,
    requiredActivityIds: ["a2"]
  }
};

test("certificate eligibility reports missing required activity failures", () => {
  const eligibility = evaluateCertificateEligibility(course, [
    { activityId: "a1", submitted: true, passed: true, scorePercent: 90 },
    { activityId: "a2", submitted: true, passed: false, scorePercent: 40 },
    { activityId: "a3", submitted: true, passed: true, scorePercent: 90 }
  ]);

  assert.equal(eligibility.eligible, false);
  assert.equal(eligibility.completionPercent, 100);
  assert.equal(eligibility.averageScore, 73);
  assert.deepEqual(eligibility.missingRequiredActivityIds, ["a2"]);
  assert.ok(eligibility.reasons.includes("required_activities_not_passed"));
});

test("certificate eligibility passes when all thresholds are met", () => {
  const eligibility = evaluateCertificateEligibility(course, [
    { activityId: "a1", submitted: true, passed: true, scorePercent: 80 },
    { activityId: "a2", submitted: true, passed: true, scorePercent: 75 },
    { activityId: "a3", submitted: true, passed: true, scorePercent: 85 }
  ]);

  assert.equal(eligibility.eligible, true);
  assert.equal(eligibility.completionPercent, 100);
  assert.equal(eligibility.averageScore, 80);
  assert.equal(eligibility.reasons.length, 0);
});
