import { z } from "zod";

import type { Config } from "../config.js";
import type {
  ActivityRubric,
  ModeActivitySubmissionPayload,
  ScoreResult
} from "@aipf/core";

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

const promptAlignmentSchema = z.enum(["weak", "okay", "strong"]);
const criterionBandSchema = z.union([z.literal(0), z.literal(0.5), z.literal(1)]);

const modePromptAnalysisSchema = z.object({
  score: z.number().finite(),
  alignment: promptAlignmentSchema,
  mixedSignals: z.boolean(),
  reason: z.string().optional(),
  revisedPrompt: z.string().optional(),
  checks: z.object({
    audience: z.boolean(),
    constraints: z.boolean(),
    outputLang: z.boolean(),
    clearGoal: z.boolean(),
    mentionsTopic: z.boolean()
  }),
  suggestions: z.array(z.string()),
  criteriaBands: z
    .object({
      roleClarity: criterionBandSchema,
      taskClarity: criterionBandSchema,
      contextRelevance: criterionBandSchema,
      modeAlignment: criterionBandSchema,
      safetyAppropriateness: criterionBandSchema,
      modeFocus: criterionBandSchema,
      audience: criterionBandSchema,
      constraints: criterionBandSchema,
      format: criterionBandSchema
    })
    .optional(),
  criticalFeedback: z.array(z.string()).optional(),
  optionalFeedback: z.array(z.string()).optional(),
  fitForPurposeOverride: z.boolean().optional()
});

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
  criteriaBands: {
    roleClarity: 0 | 0.5 | 1;
    taskClarity: 0 | 0.5 | 1;
    contextRelevance: 0 | 0.5 | 1;
    modeAlignment: 0 | 0.5 | 1;
    safetyAppropriateness: 0 | 0.5 | 1;
    modeFocus: 0 | 0.5 | 1;
    audience: 0 | 0.5 | 1;
    constraints: 0 | 0.5 | 1;
    format: 0 | 0.5 | 1;
  };
  criticalFeedback: string[];
  optionalFeedback: string[];
  fitForPurposeOverride: boolean;
  suggestions: string[];
};

export type PromptAnalysisSource = "hybrid" | "local_fallback";

export type HybridModePromptAnalysis = {
  analysis: ModePromptAnalysis;
  source: PromptAnalysisSource;
  llmError: string | null;
};

type ModeRubric = Extract<ActivityRubric, { kind: "mode_activity" }>;

type OpenAiChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
};

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

function asBoolean(value: unknown): boolean | null {
  if (typeof value !== "boolean") return null;
  return value;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asCriterionBand(value: unknown): 0 | 0.5 | 1 | null {
  return value === 0 || value === 0.5 || value === 1 ? value : null;
}

function defaultCriteriaBands(): ModePromptAnalysis["criteriaBands"] {
  return {
    roleClarity: 0,
    taskClarity: 0,
    contextRelevance: 0,
    modeAlignment: 0,
    safetyAppropriateness: 0.5,
    modeFocus: 0,
    audience: 0,
    constraints: 0,
    format: 0
  };
}

function extractCriteriaBands(details: Record<string, unknown>, checks: ModePromptAnalysis["checks"], alignment: ModePromptAnalysis["alignment"]): ModePromptAnalysis["criteriaBands"] {
  const raw = asObject(details.promptCriteriaBands);
  if (raw) {
    const roleClarity = asCriterionBand(raw.roleClarity);
    const taskClarity = asCriterionBand(raw.taskClarity);
    const contextRelevance = asCriterionBand(raw.contextRelevance);
    const modeAlignment = asCriterionBand(raw.modeAlignment);
    const safetyAppropriateness = asCriterionBand(raw.safetyAppropriateness);
    const modeFocus = asCriterionBand(raw.modeFocus);
    const audience = asCriterionBand(raw.audience);
    const constraints = asCriterionBand(raw.constraints);
    const format = asCriterionBand(raw.format);

    if (
      roleClarity !== null &&
      taskClarity !== null &&
      contextRelevance !== null &&
      modeAlignment !== null &&
      safetyAppropriateness !== null &&
      modeFocus !== null &&
      audience !== null &&
      constraints !== null &&
      format !== null
    ) {
      return {
        roleClarity,
        taskClarity,
        contextRelevance,
        modeAlignment,
        safetyAppropriateness,
        modeFocus,
        audience,
        constraints,
        format
      };
    }
  }

  const fallback = defaultCriteriaBands();
  fallback.roleClarity = checks.clearGoal ? 1 : 0.5;
  fallback.taskClarity = checks.clearGoal ? 1 : 0.5;
  fallback.contextRelevance = checks.mentionsTopic ? 1 : 0.5;
  fallback.modeAlignment = alignment === "strong" ? 1 : alignment === "okay" ? 0.5 : 0;
  fallback.modeFocus = alignment === "strong" ? 1 : alignment === "okay" ? 0.5 : 0;
  fallback.audience = checks.audience ? 1 : 0;
  fallback.constraints = checks.constraints ? 1 : 0;
  fallback.format = checks.outputLang ? 0.5 : 0;
  return fallback;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function clampPromptScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(10, Math.round(value * 10) / 10));
}

function alignmentFromScore(score: number): "weak" | "okay" | "strong" {
  if (score >= 7) return "strong";
  if (score >= 4) return "okay";
  return "weak";
}

function normalizeSuggestions(suggestions: string[]): string[] {
  const cleaned = suggestions.map((s) => s.trim()).filter((s) => s.length > 0);
  return [...new Set(cleaned)].slice(0, 8);
}

function normalizeReason(reason: string | null, score: number, alignment: "weak" | "okay" | "strong"): string {
  const text = reason?.trim() ?? "";
  if (text) return text;
  return `This prompt scored ${score}/10 and is ${alignment} for the selected mode.`;
}

function normalizeRevisedPrompt(value: string | null): string | null {
  const text = value?.trim() ?? "";
  return text.length > 0 ? text : null;
}

function extractTextContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";

  const parts: string[] = [];
  for (const item of content) {
    const row = asObject(item);
    if (!row) continue;
    if (typeof row.text === "string") parts.push(row.text);
  }
  return parts.join("\n");
}

function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith("```")) return trimmed;
  return trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
}

function buildFallbackFromPrompt(prompt: string): ModePromptAnalysis {
  return {
    score: 0,
    alignment: "weak",
    mixedSignals: false,
    reason: prompt.trim().length > 0 ? "Local fallback is active. Improve clarity and mode-specific instructions." : "No prompt text was provided yet.",
    revisedPrompt: null,
    checks: {
      audience: false,
      constraints: false,
      outputLang: false,
      clearGoal: false,
      mentionsTopic: false
    },
    criteriaBands: defaultCriteriaBands(),
    criticalFeedback: prompt.trim().length > 0 ? [] : ["Write a prompt before submitting."],
    optionalFeedback: [],
    fitForPurposeOverride: false,
    suggestions: prompt.trim().length > 0 ? [] : ["Write a prompt before submitting."]
  };
}

export function extractModePromptAnalysisFromScore(score: ScoreResult): ModePromptAnalysis | null {
  if (score.rubricKind !== "mode_activity") return null;

  const details = asObject(score.details);
  if (!details) return null;

  const promptScore = asNumber(details.promptScore);
  const promptAlignment = typeof details.promptAlignment === "string" ? details.promptAlignment : null;
  const checks = asObject(details.promptChecks);
  const mixedSignals = asBoolean(details.mixedSignals);

  if (promptScore === null) return null;
  if (promptAlignment !== "weak" && promptAlignment !== "okay" && promptAlignment !== "strong") return null;
  if (!checks) return null;
  if (mixedSignals === null) return null;

  const audience = asBoolean(checks.audience);
  const constraints = asBoolean(checks.constraints);
  const outputLang = asBoolean(checks.outputLang);
  const clearGoal = asBoolean(checks.clearGoal);
  const mentionsTopic = asBoolean(checks.mentionsTopic);
  if (audience === null || constraints === null || outputLang === null || clearGoal === null || mentionsTopic === null) {
    return null;
  }

  const parsedChecks = { audience, constraints, outputLang, clearGoal, mentionsTopic };
  const criteriaBands = extractCriteriaBands(details, parsedChecks, promptAlignment);
  const criticalFeedback = normalizeSuggestions(asStringArray(details.promptCriticalFeedback));
  const optionalFeedback = normalizeSuggestions(asStringArray(details.promptOptionalFeedback));
  const fitForPurposeOverride = asBoolean(details.promptFitForPurposeOverride) ?? false;
  const reason = normalizeReason(asString(details.promptReason), clampPromptScore(promptScore), promptAlignment);
  const revisedPrompt = normalizeRevisedPrompt(asString(details.promptRevisedPrompt));

  return {
    score: clampPromptScore(promptScore),
    alignment: promptAlignment,
    mixedSignals,
    reason,
    revisedPrompt,
    checks: parsedChecks,
    criteriaBands,
    criticalFeedback,
    optionalFeedback,
    fitForPurposeOverride,
    suggestions: normalizeSuggestions(asStringArray(details.promptSuggestions))
  };
}

function blendPromptAnalyses(local: ModePromptAnalysis, llm: ModePromptAnalysis): ModePromptAnalysis {
  const blendedScore = clampPromptScore(local.score * 0.6 + llm.score * 0.4);
  return {
    score: blendedScore,
    alignment: alignmentFromScore(blendedScore),
    mixedSignals: local.mixedSignals || llm.mixedSignals,
    reason: normalizeReason(llm.reason || local.reason, blendedScore, alignmentFromScore(blendedScore)),
    revisedPrompt: llm.revisedPrompt ?? local.revisedPrompt,
    checks: {
      audience: local.checks.audience || llm.checks.audience,
      constraints: local.checks.constraints || llm.checks.constraints,
      outputLang: local.checks.outputLang || llm.checks.outputLang,
      clearGoal: local.checks.clearGoal || llm.checks.clearGoal,
      mentionsTopic: local.checks.mentionsTopic || llm.checks.mentionsTopic
    },
    criteriaBands: local.criteriaBands,
    criticalFeedback: local.criticalFeedback,
    optionalFeedback: local.optionalFeedback,
    fitForPurposeOverride: local.fitForPurposeOverride,
    suggestions: normalizeSuggestions([...local.suggestions, ...llm.suggestions])
  };
}

async function requestModePromptAnalysisFromOpenAi(
  config: Config,
  rubric: ModeRubric,
  payload: ModeActivitySubmissionPayload,
  activityTitle: string,
  activityPrompt: string,
  attemptNumber: number
): Promise<ModePromptAnalysis | null> {
  if (!config.OPENAI_API_KEY) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(OPENAI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: config.OPENAI_MODEL,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are grading an AI learning activity prompt. Return JSON only with keys: score (0-10 number), reason (concise string), suggestions (array of concise strings), alignment (weak|okay|strong), mixedSignals (boolean), checks (audience,constraints,outputLang,clearGoal,mentionsTopic booleans), revisedPrompt (string, optional). Make suggestions mode-specific (Tutor=scaffolding/examples, Tool=output structure, Evaluator=criteria language, Simulator=turn-taking realism, Thought Partner=options/tradeoffs). If attemptNumber >= 2, include revisedPrompt as an ideal cleaned-up prompt in the selected mode. If attemptNumber < 2, return revisedPrompt as empty string. Base feedback only on the supplied rubric and prompt."
          },
          {
            role: "user",
            content: JSON.stringify({
              activityTitle,
              activityPrompt,
              rubric: {
                kind: rubric.kind,
                passingScorePercent: rubric.passingScorePercent,
                promptMinScore: rubric.promptMinScore
              },
              submission: {
                topic: payload.topic,
                promptMode: payload.promptMode,
                prompt: payload.prompt
              },
              attemptNumber,
              promptModeGuide: {
                thought_partner: "Explores options and direction.",
                tutor: "Builds understanding step by step.",
                evaluator: "Assesses quality against criteria.",
                tool: "Produces a concrete deliverable format.",
                simulator: "Runs role-play or scenario practice."
              }
            })
          }
        ]
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`openai_http_${response.status}`);
    }

    const data = (await response.json()) as OpenAiChatCompletionResponse;
    const content = extractTextContent(data.choices?.[0]?.message?.content);
    if (!content) {
      throw new Error("openai_empty_response");
    }

    const parsedJson = JSON.parse(stripCodeFence(content));
    const parsed = modePromptAnalysisSchema.parse(parsedJson);

    return {
      score: clampPromptScore(parsed.score),
      alignment: parsed.alignment,
      mixedSignals: parsed.mixedSignals,
      reason: normalizeReason(parsed.reason ?? null, clampPromptScore(parsed.score), parsed.alignment),
      revisedPrompt: normalizeRevisedPrompt(parsed.revisedPrompt ?? null),
      checks: parsed.checks,
      criteriaBands: parsed.criteriaBands ?? defaultCriteriaBands(),
      criticalFeedback: normalizeSuggestions(parsed.criticalFeedback ?? []),
      optionalFeedback: normalizeSuggestions(parsed.optionalFeedback ?? []),
      fitForPurposeOverride: parsed.fitForPurposeOverride ?? false,
      suggestions: normalizeSuggestions(parsed.suggestions)
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function getHybridModePromptAnalysis({
  config,
  rubric,
  payload,
  localScore,
  activityTitle,
  activityPrompt,
  attemptNumber = 1
}: {
  config: Config;
  rubric: ModeRubric;
  payload: ModeActivitySubmissionPayload;
  localScore: ScoreResult;
  activityTitle: string;
  activityPrompt: string;
  attemptNumber?: number;
}): Promise<HybridModePromptAnalysis> {
  const localAnalysis = extractModePromptAnalysisFromScore(localScore) ?? buildFallbackFromPrompt(payload.prompt);

  try {
    const llmAnalysis = await requestModePromptAnalysisFromOpenAi(config, rubric, payload, activityTitle, activityPrompt, attemptNumber);
    if (!llmAnalysis) {
      return { analysis: localAnalysis, source: "local_fallback", llmError: "openai_disabled" };
    }

    return {
      analysis: blendPromptAnalyses(localAnalysis, llmAnalysis),
      source: "hybrid",
      llmError: null
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "openai_request_failed";
    return {
      analysis: localAnalysis,
      source: "local_fallback",
      llmError: message
    };
  }
}

export function applyPromptAnalysisToModeScore({
  baseScore,
  rubric,
  analysis,
  source,
  llmError
}: {
  baseScore: ScoreResult;
  rubric: ModeRubric;
  analysis: ModePromptAnalysis;
  source: PromptAnalysisSource;
  llmError: string | null;
}): ScoreResult {
  const details = asObject(baseScore.details) ?? {};
  const firstChoicePercent = asNumber(details.firstChoicePercent) ?? 0;

  const promptPercent = clampPercent(analysis.score * 10);
  const scorePercent = clampPercent(Math.round(firstChoicePercent * 0.7 + promptPercent * 0.3));
  const passed = scorePercent >= rubric.passingScorePercent && analysis.score >= rubric.promptMinScore;

  return {
    ...baseScore,
    scorePercent,
    passed,
    details: {
      ...details,
      promptScore: analysis.score,
      promptAlignment: analysis.alignment,
      promptReason: analysis.reason,
      promptRevisedPrompt: analysis.revisedPrompt,
      promptChecks: analysis.checks,
      promptCriteriaBands: analysis.criteriaBands,
      promptCriticalFeedback: analysis.criticalFeedback,
      promptOptionalFeedback: analysis.optionalFeedback,
      promptFitForPurposeOverride: analysis.fitForPurposeOverride,
      promptSuggestions: analysis.suggestions,
      mixedSignals: analysis.mixedSignals,
      promptAnalysisSource: source,
      llmFallbackUsed: source === "local_fallback",
      ...(llmError ? { llmError } : {})
    }
  };
}
