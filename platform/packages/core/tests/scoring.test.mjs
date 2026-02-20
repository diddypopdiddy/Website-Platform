import assert from "node:assert/strict";
import test from "node:test";

import { scoreSubmission } from "../dist/index.js";

const quizActivity = {
  id: "quiz-1",
  type: "quiz",
  title: "Quiz",
  prompt: "Choose the best answer.",
  rubric: {
    kind: "quiz",
    passingScorePercent: 70,
    questions: [
      {
        id: "q1",
        prompt: "1 + 1 = ?",
        choices: ["1", "2", "3"],
        correctChoiceIndex: 1
      },
      {
        id: "q2",
        prompt: "2 + 2 = ?",
        choices: ["4", "5", "6"],
        correctChoiceIndex: 0
      }
    ]
  }
};

test("quiz scoring passes when score meets threshold", () => {
  const result = scoreSubmission(quizActivity, {
    kind: "quiz",
    answers: { q1: 1, q2: 0 }
  });

  assert.equal(result.rubricKind, "quiz");
  assert.equal(result.scorePercent, 100);
  assert.equal(result.passed, true);
});

test("payload kind mismatches are treated as failed attempts", () => {
  const result = scoreSubmission(quizActivity, {
    kind: "reflection",
    text: "This should fail due to payload mismatch."
  });

  assert.equal(result.scorePercent, 0);
  assert.equal(result.passed, false);
  assert.equal(result.details?.reason, "payload_kind_mismatch");
});
