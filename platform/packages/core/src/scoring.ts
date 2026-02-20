import type { ActivityContent, ActivityRubric, ModeKey, QuizQuestion } from "./content-types.js";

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

export type ModeActivitySubmissionPayload = {
  kind: "mode_activity";
  topic: string;
  promptMode: ModeKey;
  prompt: string;
  scenarioAnswers: Record<string, ModeKey | "skip">;
  answerLog?: Array<{
    scenarioId: string;
    selectedMode: ModeKey | "skip";
    locked: boolean;
    at: string;
  }>;
};

export type SubmissionPayload =
  | QuizSubmissionPayload
  | ReflectionSubmissionPayload
  | ChecklistSubmissionPayload
  | UploadSubmissionPayload
  | ModeActivitySubmissionPayload;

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

function clampPromptScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(10, Math.round(value * 10) / 10));
}

export type CriterionBand = 0 | 0.5 | 1;

export type ModePromptCriteriaBands = {
  roleClarity: CriterionBand;
  taskClarity: CriterionBand;
  contextRelevance: CriterionBand;
  modeAlignment: CriterionBand;
  safetyAppropriateness: CriterionBand;
  modeFocus: CriterionBand;
  audience: CriterionBand;
  constraints: CriterionBand;
  format: CriterionBand;
};

export type ModePromptAnalysis = {
  score: number;
  alignment: "weak" | "okay" | "strong";
  mixedSignals: boolean;
  reason: string;
  revisedPrompt: string | null;
  checks: {
    audience: boolean;
    constraints: boolean;
    outputLang: boolean;
    clearGoal: boolean;
    mentionsTopic: boolean;
  };
  criteriaBands: ModePromptCriteriaBands;
  criticalFeedback: string[];
  optionalFeedback: string[];
  fitForPurposeOverride: boolean;
  suggestions: string[];
};

const MODE_KEYWORDS: Record<ModeKey, string[]> = {
  thought_partner: ["ideas", "options", "brainstorm", "approach", "compare", "pros", "cons", "angles", "frames", "direction"],
  tutor: ["explain", "teach", "step", "example", "clarify", "misconception", "check", "quiz", "guide", "overview"],
  evaluator: ["evaluate", "critique", "assess", "score", "rubric", "criteria", "feedback", "revise", "improve", "rate", "grade"],
  tool: ["format", "convert", "create", "generate", "slides", "outline", "table", "handout", "organize", "structure", "summarize", "transform", "bullet"],
  simulator: ["simulate", "role", "ask", "questions", "q&a", "interview", "practice", "mock", "scenario", "drill", "coach", "respond", "pressure"]
};

const MODE_FOCUS_KEYWORDS: Record<ModeKey, { primary: string[]; secondary: string[] }> = {
  thought_partner: {
    primary: ["options", "brainstorm", "alternatives", "approaches", "angles", "tradeoffs", "pros", "cons"],
    secondary: ["recommend", "choose direction", "frame", "clarify priorities"]
  },
  tutor: {
    primary: ["step by step", "explain", "example", "misconception", "check understanding", "guided practice"],
    secondary: ["quiz", "question", "scaffold", "walk through", "why"]
  },
  evaluator: {
    primary: ["criteria", "rubric", "score", "rate", "assess", "grade"],
    secondary: ["prioritized fixes", "improve", "feedback", "evidence", "revise"]
  },
  tool: {
    primary: ["format", "structure", "template", "table", "outline", "json", "sections", "bullet"],
    secondary: ["deliverable", "artifact", "convert", "transform", "organize"]
  },
  simulator: {
    primary: ["role-play", "simulate", "back-and-forth", "turn", "dialogue", "interview"],
    secondary: ["challenge me", "follow-up", "realistic", "scenario", "practice"]
  }
};

const MODE_WEIGHTS: Record<ModeKey, Record<keyof ModePromptCriteriaBands, number>> = {
  thought_partner: {
    roleClarity: 0.14,
    taskClarity: 0.15,
    contextRelevance: 0.13,
    modeAlignment: 0.16,
    safetyAppropriateness: 0.11,
    modeFocus: 0.21,
    audience: 0.04,
    constraints: 0.04,
    format: 0.02
  },
  tutor: {
    roleClarity: 0.13,
    taskClarity: 0.15,
    contextRelevance: 0.12,
    modeAlignment: 0.16,
    safetyAppropriateness: 0.1,
    modeFocus: 0.25,
    audience: 0.03,
    constraints: 0.04,
    format: 0.02
  },
  evaluator: {
    roleClarity: 0.13,
    taskClarity: 0.14,
    contextRelevance: 0.12,
    modeAlignment: 0.16,
    safetyAppropriateness: 0.11,
    modeFocus: 0.25,
    audience: 0.03,
    constraints: 0.04,
    format: 0.02
  },
  tool: {
    roleClarity: 0.12,
    taskClarity: 0.14,
    contextRelevance: 0.11,
    modeAlignment: 0.16,
    safetyAppropriateness: 0.1,
    modeFocus: 0.18,
    audience: 0.02,
    constraints: 0.05,
    format: 0.12
  },
  simulator: {
    roleClarity: 0.13,
    taskClarity: 0.14,
    contextRelevance: 0.12,
    modeAlignment: 0.16,
    safetyAppropriateness: 0.11,
    modeFocus: 0.25,
    audience: 0.03,
    constraints: 0.04,
    format: 0.02
  }
};

const FIT_FOR_PURPOSE_PENALTY_CAP = 0.05;
const OPTIONAL_KEYS: Array<keyof ModePromptCriteriaBands> = ["audience", "constraints", "format"];
const CRITICAL_KEYS: Array<keyof ModePromptCriteriaBands> = [
  "roleClarity",
  "taskClarity",
  "contextRelevance",
  "modeAlignment",
  "safetyAppropriateness",
  "modeFocus"
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function bandFromScore(value: number): CriterionBand {
  if (value >= 0.85) return 1;
  if (value >= 0.35) return 0.5;
  return 0;
}

function includesAny(text: string, patterns: string[]): number {
  let hits = 0;
  for (const pattern of patterns) {
    if (text.includes(pattern)) hits += 1;
  }
  return hits;
}

function calculateModeCounts(lower: string): Record<ModeKey, number> {
  const counts: Record<ModeKey, number> = {
    thought_partner: 0,
    tutor: 0,
    evaluator: 0,
    tool: 0,
    simulator: 0
  };

  for (const [key, words] of Object.entries(MODE_KEYWORDS) as Array<[ModeKey, string[]]>) {
    for (const word of words) {
      if (lower.includes(word)) counts[key] += 1;
    }
  }

  return counts;
}

function getModeFocusBand(modeKey: ModeKey, lower: string): CriterionBand {
  const def = MODE_FOCUS_KEYWORDS[modeKey];
  const primaryHits = includesAny(lower, def.primary);
  const secondaryHits = includesAny(lower, def.secondary);
  return bandFromScore(Math.min(1, primaryHits * 0.5 + secondaryHits * 0.25));
}

function getModeSpecificFeedback(modeKey: ModeKey): string {
  switch (modeKey) {
    case "tutor":
      return "Add misconception checks and at least one concrete example to strengthen scaffolding.";
    case "tool":
      return "Specify exact output structure/format (for example: sections, schema, table, or bullets).";
    case "evaluator":
      return "Name the criteria/rubric and ask for scored feedback with prioritized fixes.";
    case "simulator":
      return "Define turn-taking for realistic back-and-forth practice (who asks, who responds, how rounds progress).";
    case "thought_partner":
      return "Ask for multiple options with tradeoffs, then request a recommended direction.";
    default:
      return "Tighten the prompt to the selected mode behavior.";
  }
}

function alignmentFromScore(score: number): "weak" | "okay" | "strong" {
  if (score >= 7) return "strong";
  if (score >= 4) return "okay";
  return "weak";
}

function buildReason({
  score,
  alignment,
  modeAlignment,
  modeFocus,
  taskClarity,
  mixedSignals
}: {
  score: number;
  alignment: "weak" | "okay" | "strong";
  modeAlignment: CriterionBand;
  modeFocus: CriterionBand;
  taskClarity: CriterionBand;
  mixedSignals: boolean;
}): string {
  if (score <= 0) return "No prompt content was detected, so the score is 0.";

  const parts: string[] = [];
  parts.push(`The prompt is ${alignment} for the selected mode.`);
  if (modeAlignment < 1) parts.push("Mode instructions are not specific enough.");
  if (modeFocus < 1) parts.push("Mode-specific behaviors are only partially requested.");
  if (taskClarity < 1) parts.push("The task outcome could be clearer.");
  if (mixedSignals) parts.push("There are mixed signals from other modes.");

  if (parts.length === 1) {
    parts.push("It is mostly fit for purpose with only minor improvements needed.");
  }

  return parts.join(" ");
}

export function analyzePromptForMode(prompt: string, modeKey: ModeKey, topic: string): ModePromptAnalysis {
  const raw = (prompt || "").trim();
  const lower = raw.toLowerCase();

  const counts = calculateModeCounts(lower);
  const modeHits = counts[modeKey] || 0;
  const otherHits = (Object.entries(counts) as Array<[ModeKey, number]>)
    .filter(([key]) => key !== modeKey)
    .reduce((sum, [, value]) => sum + value, 0);
  const maxOtherHits = (Object.entries(counts) as Array<[ModeKey, number]>)
    .filter(([key]) => key !== modeKey)
    .reduce((max, [, value]) => Math.max(max, value), 0);

  const audience =
    /(for\s+(?:[\w\s-]*?(students|grade|audience|teachers|peers|parents|learners)|\d+\w?\s*graders))/i.test(raw) ||
    /audience\s*:/.test(raw);
  const hardConstraints = /(\b\d+\s*(minutes?|words?|slides?|points?|steps?|turns?)\b)|\blimit(ed)? to\b|\bno more than\b|\bexactly\b/i.test(raw);
  const softConstraints = /\bbrief\b|\bconcise\b|\bdetailed\b|\bshort\b|\blong-form\b|\bkeep it simple\b/i.test(lower);
  const constraintsBand: CriterionBand = hardConstraints ? 1 : softConstraints ? 0.5 : 0;
  const outputAction = /(produce|provide|return|give|output|deliver|create|generate|draft|build|write)/i.test(raw);
  const explicitFormat = /\b(table|json|yaml|outline|template|bullet|sections?|checklist|rubric|matrix|csv)\b/i.test(raw);
  const formatBand: CriterionBand = explicitFormat ? 1 : outputAction ? 0.5 : 0;
  const rolePattern = /^(act as|you are|as a\b|take the role of|assume the role of)/i.test(raw) || /\b(role|persona)\b/i.test(raw);
  const taskAction = /\b(explain|teach|evaluate|assess|simulate|practice|brainstorm|compare|generate|create|produce|revise|summarize|organize|walk through)\b/i.test(lower);
  const outcomeDefined = /\b(return|deliver|output|produce|with|including|in this format|as follows)\b/i.test(lower) || explicitFormat;
  const clearGoal = rolePattern || /goal\s*:/i.test(raw) || (taskAction && outcomeDefined);
  const mentionsTopic = topic ? new RegExp(escapeRegExp(topic), "i").test(raw) : false;
  const unsafePattern =
    /\b(illegal|bypass|evade|exploit|weapon|harm|hate|self-harm|doxx|pirate|malware|ransomware|plagiarize)\b/i.test(lower);
  const safetyCue = /\b(safe|ethical|appropriate|respectful|cite sources|no personal data|age-appropriate|privacy)\b/i.test(lower);

  const roleClarity: CriterionBand = rolePattern ? 1 : taskAction ? 0.5 : 0;
  const taskClarity: CriterionBand = taskAction && outcomeDefined ? 1 : taskAction ? 0.5 : 0;
  let contextRelevance: CriterionBand = 0.5;
  if (topic) {
    contextRelevance = mentionsTopic ? 1 : raw.length >= 40 ? 0.5 : 0;
  } else if (raw.length >= 80) {
    contextRelevance = 1;
  } else if (raw.length < 20) {
    contextRelevance = 0;
  }

  let modeAlignment: CriterionBand = 0;
  if (modeHits >= 3 && modeHits >= maxOtherHits + 1) modeAlignment = 1;
  else if (modeHits >= 1) modeAlignment = 0.5;

  const safetyAppropriateness: CriterionBand = unsafePattern ? 0 : safetyCue ? 1 : 0.5;
  const modeFocus = getModeFocusBand(modeKey, lower);

  const criteriaBands: ModePromptCriteriaBands = {
    roleClarity,
    taskClarity,
    contextRelevance,
    modeAlignment,
    safetyAppropriateness,
    modeFocus,
    audience: audience ? 1 : 0,
    constraints: constraintsBand,
    format: formatBand
  };

  const mixedSignals = otherHits >= 3;
  const weights = MODE_WEIGHTS[modeKey];
  const optionalMax = OPTIONAL_KEYS.reduce((sum, key) => sum + weights[key], 0);
  const optionalEarnedRaw = OPTIONAL_KEYS.reduce((sum, key) => sum + criteriaBands[key] * weights[key], 0);
  const criticalEarned = CRITICAL_KEYS.reduce((sum, key) => sum + criteriaBands[key] * weights[key], 0);
  const fitForPurposeEligible =
    raw.length > 0 &&
    criteriaBands.modeAlignment === 1 &&
    criteriaBands.modeFocus >= 0.5 &&
    criteriaBands.roleClarity >= 0.5 &&
    criteriaBands.taskClarity >= 0.5;
  const optionalPenaltyRaw = optionalMax - optionalEarnedRaw;
  const optionalPenaltyCapped = fitForPurposeEligible ? Math.min(optionalPenaltyRaw, FIT_FOR_PURPOSE_PENALTY_CAP) : optionalPenaltyRaw;
  const optionalEarned = optionalMax - optionalPenaltyCapped;
  const fitForPurposeOverride = fitForPurposeEligible && optionalPenaltyCapped < optionalPenaltyRaw;

  const weightedScore = criticalEarned + optionalEarned;
  const score = raw ? clampPromptScore(weightedScore * 10) : 0;
  const alignment = alignmentFromScore(score);
  const reason = buildReason({
    score,
    alignment,
    modeAlignment: criteriaBands.modeAlignment,
    modeFocus: criteriaBands.modeFocus,
    taskClarity: criteriaBands.taskClarity,
    mixedSignals
  });

  const criticalFeedback: string[] = [];
  const optionalFeedback: string[] = [];
  if (!raw) criticalFeedback.push("Write a prompt before submitting.");
  if (criteriaBands.roleClarity < 1) criticalFeedback.push("State the role up front (for example, 'Act as...' or 'You are...').");
  if (criteriaBands.taskClarity < 1) criticalFeedback.push("Clarify the task and what a successful response must include.");
  if (criteriaBands.contextRelevance < 1 && topic) criticalFeedback.push("Reference the selected topic directly so the response stays grounded.");
  if (criteriaBands.modeAlignment < 1) criticalFeedback.push("Tighten wording so instructions stay in the selected mode.");
  if (criteriaBands.modeFocus < 1) criticalFeedback.push(getModeSpecificFeedback(modeKey));
  if (criteriaBands.safetyAppropriateness < 1) {
    optionalFeedback.push("Add a safety/appropriateness boundary (for example: age-appropriate, respectful, no personal data).");
  }
  if (mixedSignals) criticalFeedback.push("Remove mixed-mode instructions or split them into separate prompts.");
  if (criteriaBands.audience < 1) optionalFeedback.push("Optional booster: name the audience (for example, peers, 9th graders, or teachers).");
  if (criteriaBands.constraints < 1) optionalFeedback.push("Optional booster: add length/time constraints so output is easier to use.");
  if (criteriaBands.format < 1) optionalFeedback.push("Optional booster: specify output format (table, bullets, sections, or schema).");

  return {
    score,
    alignment,
    mixedSignals,
    reason,
    revisedPrompt: null,
    checks: {
      audience,
      constraints: constraintsBand >= 0.5,
      outputLang: formatBand >= 0.5 || outputAction,
      clearGoal,
      mentionsTopic
    },
    criteriaBands,
    criticalFeedback,
    optionalFeedback,
    fitForPurposeOverride,
    suggestions: [...criticalFeedback, ...optionalFeedback].slice(0, 10)
  };
}

function scoreQuiz(rubric: Extract<ActivityRubric, { kind: "quiz" }>, payload: QuizSubmissionPayload): ScoreResult {
  const questions: QuizQuestion[] = rubric.questions;
  if (questions.length === 0) {
    return { rubricKind: "quiz", scorePercent: 0, passed: false, details: { reason: "no_questions" } };
  }

  let correct = 0;
  let total = 0;
  const perQuestion = questions.map((q) => {
    const selected = payload.answers[q.id];
    const isVerificationQuestion = q.id.startsWith("verification_card_");
    const isVerificationMethodQuestion = isVerificationQuestion && q.id.endsWith("_method");
    const isVerificationBucketQuestion = isVerificationQuestion && q.id.endsWith("_bucket");

    if (isVerificationMethodQuestion) {
      return {
        questionId: q.id,
        selectedChoiceIndex: typeof selected === "number" ? selected : null,
        correctChoiceIndex: q.correctChoiceIndex,
        correct: false,
        graded: false,
        explanation: q.explanation ?? null
      };
    }

    if (isVerificationBucketQuestion && typeof selected !== "number") {
      return {
        questionId: q.id,
        selectedChoiceIndex: null,
        correctChoiceIndex: q.correctChoiceIndex,
        correct: false,
        graded: false,
        explanation: q.explanation ?? null
      };
    }

    total += 1;
    const isCorrect = typeof selected === "number" && selected === q.correctChoiceIndex;
    if (isCorrect) correct += 1;
    return {
      questionId: q.id,
      selectedChoiceIndex: typeof selected === "number" ? selected : null,
      correctChoiceIndex: q.correctChoiceIndex,
      correct: isCorrect,
      graded: true,
      explanation: q.explanation ?? null
    };
  });

  if (total === 0) {
    return {
      rubricKind: "quiz",
      scorePercent: 0,
      passed: false,
      details: {
        correct: 0,
        total: 0,
        perQuestion,
        passingScorePercent: rubric.passingScorePercent,
        reason: "no_graded_questions"
      }
    };
  }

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

function scoreModeActivity(
  rubric: Extract<ActivityRubric, { kind: "mode_activity" }>,
  payload: ModeActivitySubmissionPayload
): ScoreResult {
  const scenarios = rubric.scenarios;
  if (scenarios.length === 0) {
    return { rubricKind: "mode_activity", scorePercent: 0, passed: false, details: { reason: "no_scenarios" } };
  }

  const answeredEntries = Object.entries(payload.scenarioAnswers ?? {}).filter(([, selectedMode]) => selectedMode && selectedMode !== "skip");
  const singleAnsweredId = answeredEntries.length === 1 ? answeredEntries[0][0] : null;
  const singleScenario = singleAnsweredId ? scenarios.find((scenario) => scenario.id === singleAnsweredId) : null;

  const scenarioBreakdown = singleScenario
    ? [
        {
          scenarioId: singleScenario.id,
          correctMode: singleScenario.correctMode,
          selectedMode: payload.scenarioAnswers[singleScenario.id] ?? "skip",
          correct: (payload.scenarioAnswers[singleScenario.id] ?? "skip") === singleScenario.correctMode
        }
      ]
    : scenarios.map((scenario) => {
        const selectedMode = payload.scenarioAnswers?.[scenario.id] ?? "skip";
        const correct = selectedMode === scenario.correctMode;
        return {
          scenarioId: scenario.id,
          correctMode: scenario.correctMode,
          selectedMode,
          correct
        };
      });

  const total = scenarioBreakdown.length;
  const firstChoiceCorrect = scenarioBreakdown.filter((s) => s.correct).length;
  const skipped = scenarioBreakdown.filter((s) => s.selectedMode === "skip").length;
  const firstChoiceIncorrect = total - firstChoiceCorrect - skipped;
  const firstChoicePercent = clampPercent((firstChoiceCorrect / total) * 100);

  const promptAnalysis = analyzePromptForMode(payload.prompt, payload.promptMode, payload.topic);
  const promptPercent = clampPercent(promptAnalysis.score * 10);

  // Weighted blend: scenario decisions matter most, prompt quality still counts.
  const scorePercent = clampPercent(Math.round(firstChoicePercent * 0.7 + promptPercent * 0.3));
  const passed = scorePercent >= rubric.passingScorePercent && promptAnalysis.score >= rubric.promptMinScore;

  return {
    rubricKind: "mode_activity",
    scorePercent,
    passed,
    details: {
      scenarioTotal: total,
      firstChoiceCorrect,
      firstChoiceIncorrect,
      skipped,
      firstChoicePercent,
      promptMode: payload.promptMode,
      promptScore: promptAnalysis.score,
      promptAlignment: promptAnalysis.alignment,
      promptReason: promptAnalysis.reason,
      promptRevisedPrompt: promptAnalysis.revisedPrompt,
      promptChecks: promptAnalysis.checks,
      promptCriteriaBands: promptAnalysis.criteriaBands,
      promptCriticalFeedback: promptAnalysis.criticalFeedback,
      promptOptionalFeedback: promptAnalysis.optionalFeedback,
      promptFitForPurposeOverride: promptAnalysis.fitForPurposeOverride,
      promptSuggestions: promptAnalysis.suggestions,
      mixedSignals: promptAnalysis.mixedSignals,
      scenarioBreakdown,
      answerLog: payload.answerLog ?? []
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
      return scoreQuiz(activity.rubric, payload as QuizSubmissionPayload);
    case "reflection":
      return scoreReflection(activity.rubric, payload as ReflectionSubmissionPayload);
    case "checklist":
      return scoreChecklist(activity.rubric, payload as ChecklistSubmissionPayload);
    case "upload":
      return scoreUpload(activity.rubric, payload as UploadSubmissionPayload);
    case "mode_activity":
      return scoreModeActivity(activity.rubric, payload as ModeActivitySubmissionPayload);
    default: {
      const _exhaustive: never = activity.rubric;
      void _exhaustive;
      return { rubricKind: "reflection", scorePercent: 0, passed: false, details: { reason: "unknown_rubric" } };
    }
  }
}
