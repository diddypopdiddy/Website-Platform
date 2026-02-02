import type { ActivityContent, ActivityRubric, QuizQuestion } from "./content-types.js";

export type QuizSubmissionPayload = {
  kind: "quiz";
  // Map question id -> selected choice index
  answers: Record<string, number>;
};

export type ReflectionSubmissionPayload = {
  kind: "reflection";
  text: string;
};

export type ChecklistSubmissionPayload = {
  kind: "checklist";
  checkedItemIds: string[];
};

export type UploadSubmissionPayload = {
  kind: "upload";
  fileKey: string;
  originalFilename: string;
};

export type SubmissionPayload =
  | QuizSubmissionPayload
  | ReflectionSubmissionPayload
  | ChecklistSubmissionPayload
  | UploadSubmissionPayload;

export type ScoreResult = {
  rubricKind: ActivityRubric["kind"];
  scorePercent: number; // 0..100
  passed: boolean;
  // Free-form metadata suitable for showing feedback.
  details?: Record<string, unknown>;
};

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function scoreQuiz(rubric: Extract<ActivityRubric, { kind: "quiz" }>, payload: QuizSubmissionPayload): ScoreResult {
  const questions: QuizQuestion[] = rubric.questions;
  const total = questions.length;
  if (total === 0) {
    return { rubricKind: "quiz", scorePercent: 0, passed: false, details: { reason: "no_questions" } };
  }

  let correct = 0;
  const perQuestion = questions.map((q) => {
    const selected = payload.answers[q.id];
    const isCorrect = typeof selected === "number" && selected === q.correctChoiceIndex;
    if (isCorrect) correct += 1;
    return {
      questionId: q.id,
      selectedChoiceIndex: typeof selected === "number" ? selected : null,
      correctChoiceIndex: q.correctChoiceIndex,
      correct: isCorrect,
      explanation: q.explanation ?? null
    };
  });

  const scorePercent = clampPercent((correct / total) * 100);
  const passed = scorePercent >= rubric.passingScorePercent;
  return {
    rubricKind: "quiz",
    scorePercent,
    passed,
    details: {
      correct,
      total,
      perQuestion,
      passingScorePercent: rubric.passingScorePercent
    }
  };
}

function scoreReflection(
  rubric: Extract<ActivityRubric, { kind: "reflection" }>,
  payload: ReflectionSubmissionPayload
): ScoreResult {
  const text = payload.text ?? "";
  const chars = text.trim().length;
  const meetsMin = chars >= rubric.minChars;
  // Reflection is "pass on submit" but still guards against empty/too-short.
  const passed = meetsMin && rubric.passing === "submitted";
  const scorePercent = passed ? 100 : clampPercent((chars / Math.max(1, rubric.minChars)) * 100);
  return {
    rubricKind: "reflection",
    scorePercent,
    passed,
    details: {
      minChars: rubric.minChars,
      submittedChars: chars
    }
  };
}

function scoreChecklist(
  rubric: Extract<ActivityRubric, { kind: "checklist" }>,
  payload: ChecklistSubmissionPayload
): ScoreResult {
  const required = new Set(rubric.requiredItemIds);
  const checked = new Set(payload.checkedItemIds ?? []);
  let satisfied = 0;
  for (const itemId of required) {
    if (checked.has(itemId)) satisfied += 1;
  }
  const total = required.size;
  const scorePercent = total === 0 ? 0 : clampPercent((satisfied / total) * 100);
  const passed = total > 0 && satisfied === total;
  return {
    rubricKind: "checklist",
    scorePercent,
    passed,
    details: { satisfied, total }
  };
}

function scoreUpload(rubric: Extract<ActivityRubric, { kind: "upload" }>, payload: UploadSubmissionPayload): ScoreResult {
  const fileKey = payload.fileKey ?? "";
  const passed = fileKey.trim().length > 0 && rubric.passing === "uploaded";
  return {
    rubricKind: "upload",
    scorePercent: passed ? 100 : 0,
    passed,
    details: {
      fileKey: fileKey || null,
      originalFilename: payload.originalFilename || null
    }
  };
}

export function scoreSubmission(activity: ActivityContent, payload: SubmissionPayload): ScoreResult {
  // Defensive: treat mismatches as failed attempts.
  if (activity.rubric.kind !== payload.kind) {
    return {
      rubricKind: activity.rubric.kind,
      scorePercent: 0,
      passed: false,
      details: { reason: "payload_kind_mismatch" }
    };
  }

  switch (activity.rubric.kind) {
    case "quiz":
      return scoreQuiz(activity.rubric, payload);
    case "reflection":
      return scoreReflection(activity.rubric, payload);
    case "checklist":
      return scoreChecklist(activity.rubric, payload);
    case "upload":
      return scoreUpload(activity.rubric, payload);
    default: {
      const _exhaustive: never = activity.rubric;
      return { rubricKind: "reflection", scorePercent: 0, passed: false, details: { reason: "unknown_rubric" } };
    }
  }
}
