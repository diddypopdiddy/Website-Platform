import React, { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { analyzePromptForMode } from "@aipf/core";
import type {
  ActivityContent,
  CourseContent,
  ModeActivitySubmissionPayload,
  ModeKey,
  ModePromptAnalysis,
  ScoreResult,
  SubmissionPayload
} from "@aipf/core";

import { apiJson, getErrorMessage } from "../api";
import { useAuth } from "../auth";
import {
  AiApplicationsMatchingGame,
  AiHistoryTimelineGame,
  HowAiWorksProcessWalkthrough,
  HowAiWorksTokenizerDemo,
  WhatIsAiFillBlanksGame
} from "./activity/AiLiteracyGames";
import { CompetencySortingGameForm } from "./activity/CompetencySortingGameForm";

type SubmissionResponse = {
  activityId: string;
  score: ScoreResult;
  progress: { completedActivityIds: string[] };
};

type ModeAnswer = ModeKey;

type PromptAnalysis = ModePromptAnalysis;

type PromptAnalysisResponse = {
  analysis: PromptAnalysis;
  source: "hybrid" | "local_fallback";
  fallback: boolean;
};

type SpiralLane = "guided" | "self_directed";
type SpiralPostDecision = "ready" | "refine";

type SpiralChatTurn = {
  role: "user" | "assistant";
  content: string;
  at: string;
};

type SpiralChatResponse = {
  reply: string;
  source: "openai" | "local_fallback";
  fallback: boolean;
};

type SpiralApplyDraft = {
  lane: SpiralLane;
  guidedTaskId: string;
  customTask: string;
  planModel: string;
  planMode: ModeKey;
  starterPrompt: string;
  expectedResult: string;
  ethicsChecks: Record<string, boolean>;
  ethicsNotes: string;
  chatInput: string;
  chatMessages: SpiralChatTurn[];
  chatSource: "openai" | "local_fallback" | null;
  postDecision: SpiralPostDecision;
  postNotes: string;
  publishOutput: string;
  publishEvidence: string;
  reflectionWorked: string;
  reflectionDidNot: string;
  reflectionChange: string;
};

type ModeScoreDetails = {
  scenarioTotal: number;
  firstChoiceCorrect: number;
  firstChoicePercent: number;
  promptScore: number;
  promptReason: string;
  promptRevisedPrompt: string | null;
  promptAlignment: string;
  mixedSignals: boolean;
  promptSuggestions: string[];
  promptAnalysisSource?: string;
};

const MODE_KEYS: ModeKey[] = ["thought_partner", "tutor", "evaluator", "tool", "simulator"];

const MODE_META: Record<ModeKey, { label: string; blurb: string }> = {
  thought_partner: {
    label: "Ideation Mode",
    blurb: "Explore options and choose direction before producing artifacts."
  },
  tutor: {
    label: "Tutor",
    blurb: "Build understanding and close knowledge gaps."
  },
  evaluator: {
    label: "Evaluator",
    blurb: "Judge quality against criteria and identify improvements."
  },
  tool: {
    label: "Tool",
    blurb: "Transform ideas into structured outputs."
  },
  simulator: {
    label: "Simulator",
    blurb: "Practice readiness through role-play and pressure testing."
  }
};

const MODE_ICON: Record<ModeKey, string> = {
  thought_partner: "TP",
  tutor: "TU",
  evaluator: "EV",
  tool: "TL",
  simulator: "SM"
};

const AI_LITERACY_SECTIONS = [
  {
    id: "definition",
    title: "What Is AI",
    icon: "AI",
    text: "AI literacy grounds your understanding of how to use AI well. These are not rules you must memorize for every use, but foundational ideas that improve judgment, use, and augmentation.",
    points: [
      "AI is computer code written and designed by humans.",
      "It performs tasks on a computer that were traditionally done by people.",
      "It is a tool people direct, evaluate, and refine."
    ]
  },
  {
    id: "history",
    title: "AI History",
    icon: "H",
    text: "AI history is best understood as waves of breakthroughs, slowdowns, and acceleration.",
    points: [
      "Sort milestone groups into the correct time periods in the game below."
    ]
  },
  {
    id: "how_ai_works",
    title: "How AI Works",
    icon: "HOW",
    text: "When many people say AI today, they mean chat-based large language models (LLMs) that read and write natural language.",
    points: [
      "From question to answer: your prompt is split into tokens (small text pieces).",
      "The model predicts the most likely next token, then repeats this step until a full response appears.",
      "This is pattern matching from training data, not certainty.",
      "Some AI products can use tools (like web search) to fetch information, but the core process is still next-token prediction.",
      "Limits to remember: AI can be wrong or vague, may sound confident when mistaken, and very long inputs may need trimming."
    ]
  },
  {
    id: "applications",
    title: "Current Applications",
    icon: "APP",
    text: "Most AI you use today is narrow AI: systems built to do one specific task well.",
    points: [
      "Everyday examples: spam filters, social feeds, recommendations, fraud detection, GPS routing, translation, voice assistants, and face unlock.",
      "In education, narrow AI can describe what happened (completion rates, time on task, score trends), helping teams make data-informed decisions.",
      "It can also predict what might happen next (for example likely growth/performance patterns) to support earlier interventions.",
      "Some systems prescribe next actions by recommending targeted practice paths or resources based on student readiness.",
      "Generative AI tools produce new text, images, audio, or video from prompts, but still need human goals, review, and verification.",
      "Real-world impact: tasks that once required full human effort (route planning, fraud review, voice recognition, drafting language) are now AI-assisted, so people focus more on judgment and context."
    ]
  }
] as const;

const CORE_COMPETENCY_INTRO_SECTIONS = [
  {
    id: "prompting",
    title: "Prompting",
    text: "Prompting is how you set the working space for AI so it can produce useful output.",
    points: [
      "Give AI a clear role to set boundaries for how it should respond.",
      "Describe the task explicitly, for example: \"Your task is to...\".",
      "Add context and constraints such as audience, format, tone, length, and what not to do.",
      "Iterate when needed by adding more context or tighter constraints."
    ]
  },
  {
    id: "data_privacy",
    title: "Data & Privacy",
    text: "Data and privacy means understanding what you can safely enter into AI systems and what you should keep out.",
    points: [
      "Some platform inputs may be used for model improvement depending on settings and account type.",
      "Check data controls in each platform before sharing sensitive information.",
      "Protection levels can differ across free, paid, and enterprise subscriptions.",
      "Anonymize or generalize personal and sensitive details whenever possible."
    ]
  },
  {
    id: "verification",
    title: "Verification",
    text: "Verification means treating AI output as draft content that could be incomplete, outdated, or wrong.",
    points: [
      "Ask AI for sources when it makes factual claims.",
      "Open and verify those sources directly or run a manual search in trusted references.",
      "Use traditional search and official documents to confirm important details.",
      "For high-stakes topics, consult a human expert before acting."
    ]
  },
  {
    id: "ethics",
    title: "Ethics",
    text: "Ethics means deciding when AI use is appropriate, inappropriate, or a gray-area judgment call.",
    points: [
      "Start with why you are using AI and whether it supports learning, fairness, and responsible outcomes.",
      "Check bias in your prompt assumptions and in the model's response.",
      "Use extra caution when decisions affect people, equity, grading, safety, or trust.",
      "Keep human judgment in the loop when accountability matters."
    ]
  }
] as const;

const MODES_INTRO_SECTIONS: Array<{
  id: ModeKey;
  title: string;
  shortTitle: string;
  intro: string;
  panels: Array<{ heading: string; body: string }>;
}> = [
  {
    id: "thought_partner",
    title: "Mode 1: Ideation",
    shortTitle: "Ideation",
    intro: "Generate options fast. Find one idea worth chasing.",
    panels: [
      {
        heading: "Goal",
        body: "Generate options fast. Find one idea worth chasing."
      },
      {
        heading: "Key Action",
        body:
          "Brainstorm multiple approaches for your teaching goal. Push for variety over quality at this stage. Avoid settling on the first idea."
      },
      {
        heading: "Pro-Tip",
        body:
          "If you stall, do one more ideation pass, then pick the best and move. Do not farm for perfect ideas."
      },
      {
        heading: "When to Switch to Tutor",
        body:
          "Switch when you feel a spark and can say, \"That looks interesting, I think I would use that.\""
      }
    ]
  },
  {
    id: "tutor",
    title: "Mode 2: Tutor",
    shortTitle: "Tutor",
    intro: "Build understanding and learn something new.",
    panels: [
      {
        heading: "Goal",
        body: "Build understanding and learn something new."
      },
      {
        heading: "Key Action",
        body:
          "Ask clarifying questions. Add your constraints. Ask for connections to related topics and ask to simplify when needed."
      },
      {
        heading: "When to Switch to Evaluator",
        body:
          "Tutor mode ends when you can explain the plan simply in your own words, for example: \"So if I understand correctly...\""
      }
    ]
  },
  {
    id: "evaluator",
    title: "Mode 3: Evaluator",
    shortTitle: "Evaluator",
    intro: "Verify your understanding and catch weak points before building materials.",
    panels: [
      {
        heading: "Goal",
        body: "Verify your understanding and catch weak points before building materials."
      },
      {
        heading: "Key Actions",
        body:
          "Provide your current understanding, lesson plan, or draft and ask for a critique. Ask AI to analyze differences, similarities, and possible adjustments."
      },
      {
        heading: "Caveat",
        body: "Switch back to Tutor if Evaluator reveals significant confusion or missing steps."
      },
      {
        heading: "When to Switch to Tool",
        body:
          "Switch when AI confirms or corrects your understanding and you can name the specific outputs you need."
      }
    ]
  },
  {
    id: "tool",
    title: "Mode 4: Tool",
    shortTitle: "Tool",
    intro: "Turn your clarified plan into usable materials, fast.",
    panels: [
      {
        heading: "Goal",
        body: "Turn your clarified plan into usable materials, fast."
      },
      {
        heading: "Key Action",
        body: "Request the specific outputs you need and be explicit."
      },
      {
        heading: "Typical Outputs",
        body:
          "Custom images, formatted text, automated research (web/deep research), content generation, and content variations."
      },
      {
        heading: "Know When to Stop",
        body:
          "Stop when you have a lesson you could teach tomorrow. If you are still confused about the plan, return to Tutor or Evaluator."
      }
    ]
  },
  {
    id: "simulator",
    title: "Simulator Mode",
    shortTitle: "Simulator",
    intro: "Use this optional mode when delivery is high-stakes.",
    panels: [
      {
        heading: "Best Use Cases",
        body:
          "Use when running a lesson for the first time and anticipating pushback or confusion, or when preparing for sensitive, high-clarity conversations."
      },
      {
        heading: "Quick Activity",
        body: "Simulate the first 60 seconds of lesson delivery and ask AI for feedback."
      },
      {
        heading: "When to Stop",
        body:
          "Stop when you have identified 3 likely challenges, your best responses, and 1-2 adjustments to your plan."
      }
    ]
  }
];

const SPIRAL_INTRO_SECTIONS = [
  {
    id: "pre_production",
    title: "Pre-Production",
    icon: "PRE",
    text: "Pre-production is where you identify the task you are trying to complete with AI and build a pre-production plan before prompting.",
    points: [
      "Define the exact task and outcome you are trying to produce.",
      "Choose the AI model you will use.",
      "Choose the AI mode that matches the task.",
      "Write the starting prompt you will begin with.",
      "State expected results so quality can be judged.",
      "Complete a basic ethics and data checklist before sharing inputs."
    ]
  },
  {
    id: "production",
    title: "Production",
    icon: "PROD",
    text: "Production is the actual prompting stage where you run the plan and generate output with AI.",
    points: [
      "Use your pre-production plan to guide prompts.",
      "Keep prompts aligned to the task, mode, and expected result.",
      "Track key prompt-response turns for process evidence."
    ]
  },
  {
    id: "post_production",
    title: "Post-Production",
    icon: "POST",
    text: "Post-production is where you decide whether results are ready for finalization or need refinement.",
    points: [
      "If the result is strong, prepare it for finalization inside your activity submission workspace.",
      "If the result is weak or incomplete, revise prompts and continue prompting.",
      "Fine-tune language, structure, and quality before publishing."
    ]
  },
  {
    id: "publish_reflect",
    title: "Publish & Reflect",
    icon: "PUB",
    text: "Publish means integrating AI outputs into the final product and submitting required evidence. Reflect means evaluating whether the process worked and what to change next time.",
    points: [
      "Publish: integrate AI-supported work into the final deliverable.",
      "Submit required process evidence, such as your AI conversation when assignment rules require it.",
      "Example: for an essay, submit the final essay plus the AI conversation that supported it.",
      "Reflect: note what worked, what did not, and what you would adjust in future cycles."
    ]
  }
] as const;

const SPIRAL_TASK_TEMPLATES = [
  {
    id: "essay_argument",
    title: "Argument Essay",
    task: "Draft and refine a 900-1200 word argument essay using class evidence.",
    suggestedMode: "evaluator" as ModeKey,
    starterPrompt:
      "You are an evaluator. Review my thesis and outline for an argument essay. Score them against clarity, evidence alignment, and counterargument quality. Give prioritized revisions.",
    expectedResult:
      "A revised thesis and outline with clear claims, evidence plan, and prioritized improvements I can apply in my own writing."
  },
  {
    id: "lesson_plan",
    title: "Lesson Plan",
    task: "Create a standards-aligned 50-minute lesson plan with activities and checks for understanding.",
    suggestedMode: "tool" as ModeKey,
    starterPrompt:
      "You are a curriculum design tool. Build a 50-minute lesson plan on my topic with objectives, sequence, formative checks, and materials.",
    expectedResult:
      "A classroom-ready lesson plan with timing, activity flow, and clear formative assessment checkpoints."
  },
  {
    id: "family_email",
    title: "Family Communication",
    task: "Write and refine a parent/family communication about student progress and next steps.",
    suggestedMode: "tool" as ModeKey,
    starterPrompt:
      "You are a communication tool. Draft a concise family email in plain language with strengths, concerns, and next steps. Keep tone supportive and specific.",
    expectedResult:
      "A polished message that is clear, respectful, and actionable for families."
  },
  {
    id: "presentation_prep",
    title: "Presentation Prep",
    task: "Prepare for a class presentation with talking points and Q&A practice.",
    suggestedMode: "simulator" as ModeKey,
    starterPrompt:
      "You are a simulator. Run a presentation practice round with likely audience questions, then critique my answers and suggest tighter responses.",
    expectedResult:
      "A stronger presentation structure and improved responses to likely audience questions."
  }
] as const;

const SPIRAL_ETHICS_CHECKS = [
  { id: "no_sensitive_data", label: "I will not share sensitive or identifying data." },
  { id: "verify_claims", label: "I will verify factual or high-stakes claims before using them." },
  { id: "retain_authorship", label: "I will keep human authorship and decision-making responsibility." },
  { id: "disclose_if_required", label: "I will disclose AI assistance when class/work policy requires it." },
  { id: "bias_tone_review", label: "I will review outputs for bias, tone, and appropriateness." }
] as const;

function createDefaultSpiralDraft(): SpiralApplyDraft {
  return {
    lane: "guided",
    guidedTaskId: SPIRAL_TASK_TEMPLATES[0].id,
    customTask: "",
    planModel: "gpt-4o-mini",
    planMode: "tool",
    starterPrompt: "",
    expectedResult: "",
    ethicsChecks: {},
    ethicsNotes: "",
    chatInput: "",
    chatMessages: [],
    chatSource: null,
    postDecision: "ready",
    postNotes: "",
    publishOutput: "",
    publishEvidence: "",
    reflectionWorked: "",
    reflectionDidNot: "",
    reflectionChange: ""
  };
}

function truncateText(text: string, max: number): string {
  const normalized = text.trim();
  if (normalized.length <= max) return normalized;
  return `${normalized.slice(0, max - 1)}...`;
}

function isModeKey(value: unknown): value is ModeKey {
  return typeof value === "string" && MODE_KEYS.includes(value as ModeKey);
}

function parseSpiralDraft(raw: string | null): SpiralApplyDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    const row = asObject(parsed);
    if (!row) return null;

    const lane = row.lane === "guided" || row.lane === "self_directed" ? row.lane : "guided";
    const planMode = isModeKey(row.planMode) ? row.planMode : "tool";
    const postDecision = row.postDecision === "refine" ? "refine" : "ready";
    const chatSource = row.chatSource === "openai" || row.chatSource === "local_fallback" ? row.chatSource : null;

    const draft = createDefaultSpiralDraft();
    return {
      ...draft,
      lane,
      guidedTaskId: typeof row.guidedTaskId === "string" ? row.guidedTaskId : draft.guidedTaskId,
      customTask: typeof row.customTask === "string" ? row.customTask : "",
      planModel: typeof row.planModel === "string" ? row.planModel : draft.planModel,
      planMode,
      starterPrompt: typeof row.starterPrompt === "string" ? row.starterPrompt : "",
      expectedResult: typeof row.expectedResult === "string" ? row.expectedResult : "",
      ethicsChecks: asObject(row.ethicsChecks) as Record<string, boolean> | null ?? {},
      ethicsNotes: typeof row.ethicsNotes === "string" ? row.ethicsNotes : "",
      chatInput: typeof row.chatInput === "string" ? row.chatInput : "",
      chatMessages: Array.isArray(row.chatMessages)
        ? row.chatMessages
            .map((item) => asObject(item))
            .filter((item): item is Record<string, unknown> => Boolean(item))
            .filter((item) => (item.role === "user" || item.role === "assistant") && typeof item.content === "string")
            .slice(-24)
            .map((item) => ({
              role: item.role as "user" | "assistant",
              content: truncateText(item.content as string, 4000),
              at: typeof item.at === "string" ? item.at : new Date().toISOString()
            }))
        : [],
      chatSource,
      postDecision,
      postNotes: typeof row.postNotes === "string" ? row.postNotes : "",
      publishOutput: typeof row.publishOutput === "string" ? row.publishOutput : "",
      publishEvidence: typeof row.publishEvidence === "string" ? row.publishEvidence : "",
      reflectionWorked: typeof row.reflectionWorked === "string" ? row.reflectionWorked : "",
      reflectionDidNot: typeof row.reflectionDidNot === "string" ? row.reflectionDidNot : "",
      reflectionChange: typeof row.reflectionChange === "string" ? row.reflectionChange : ""
    };
  } catch {
    return null;
  }
}

function buildSpiralSubmissionText({
  task,
  draft,
  ethicsLabels
}: {
  task: string;
  draft: SpiralApplyDraft;
  ethicsLabels: string[];
}): string {
  const transcript = draft.chatMessages
    .slice(-8)
    .map((turn, index) => `${index + 1}. ${turn.role.toUpperCase()}: ${truncateText(turn.content, 420)}`)
    .join("\n");

  const body = [
    "Production Spiral Studio Submission",
    "",
    `Lane: ${draft.lane === "guided" ? "Guided task" : "My real task"}`,
    "",
    "Pre-Production Plan",
    `Task: ${task}`,
    `Model: ${draft.planModel.trim()}`,
    `Mode: ${MODE_META[draft.planMode].label}`,
    `Starter Prompt: ${draft.starterPrompt.trim()}`,
    `Expected Result: ${draft.expectedResult.trim()}`,
    `Ethics/Data Checklist: ${ethicsLabels.join(" | ")}`,
    `Additional Ethics Notes: ${draft.ethicsNotes.trim() || "None provided."}`,
    "",
    "Production",
    `User Turns: ${draft.chatMessages.filter((turn) => turn.role === "user").length}`,
    `Assistant Turns: ${draft.chatMessages.filter((turn) => turn.role === "assistant").length}`,
    `Chat Source: ${draft.chatSource ?? "unknown"}`,
    "Transcript (latest turns):",
    transcript || "No transcript recorded.",
    "",
    "Post-Production",
    `Decision: ${draft.postDecision === "ready" ? "Ready to finalize" : "Needs more iteration"}`,
    `Notes: ${draft.postNotes.trim() || "No post-production notes provided."}`,
    "",
    "Publish",
    `Final Product Integration: ${draft.publishOutput.trim()}`,
    `Conversation Evidence Notes: ${draft.publishEvidence.trim()}`,
    "",
    "Reflect",
    `What worked: ${draft.reflectionWorked.trim()}`,
    `What did not work: ${draft.reflectionDidNot.trim()}`,
    `What to change next time: ${draft.reflectionChange.trim()}`
  ].join("\n");

  return body.length > 7800 ? `${body.slice(0, 7790)}...` : body;
}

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

function readModeScoreDetails(score: ScoreResult): ModeScoreDetails | null {
  if (score.rubricKind !== "mode_activity") return null;
  const details = asObject(score.details);
  if (!details) return null;

  const scenarioTotal = asNumber(details.scenarioTotal) ?? 0;
  const firstChoiceCorrect = asNumber(details.firstChoiceCorrect) ?? 0;
  const firstChoicePercent = asNumber(details.firstChoicePercent) ?? 0;
  const promptScore = asNumber(details.promptScore) ?? 0;
  const promptReason = typeof details.promptReason === "string" ? details.promptReason : "";
  const promptRevisedPrompt = typeof details.promptRevisedPrompt === "string" ? details.promptRevisedPrompt : null;
  const promptAlignment = typeof details.promptAlignment === "string" ? details.promptAlignment : "unknown";
  const mixedSignals = asBoolean(details.mixedSignals) ?? false;
  const promptSuggestions = asStringArray(details.promptSuggestions);
  const promptAnalysisSource = typeof details.promptAnalysisSource === "string" ? details.promptAnalysisSource : undefined;

  return {
    scenarioTotal,
    firstChoiceCorrect,
    firstChoicePercent,
    promptScore,
    promptReason,
    promptRevisedPrompt,
    promptAlignment,
    mixedSignals,
    promptSuggestions,
    promptAnalysisSource
  };
}

export function ActivityPage() {
  const auth = useAuth();
  const params = useParams();
  const slug = params.slug!;
  const activityId = params.activityId!;
  const nav = useNavigate();

  const [course, setCourse] = useState<CourseContent | null>(null);
  const [activity, setActivity] = useState<ActivityContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [result, setResult] = useState<SubmissionResponse | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const courseRes = await apiJson<CourseContent>(`/api/app/courses/${encodeURIComponent(slug)}`);
      const act = courseRes.modules.flatMap((m) => m.activities).find((a) => a.id === activityId) ?? null;
      if (!act) throw new Error("activity_not_found");
      setCourse(courseRes);
      setActivity(act);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "We couldn't load this activity. Please refresh and try again."));
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    if (!auth.entitled) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, activityId, auth.entitled]);

  const submit = async (payload: SubmissionPayload) => {
    setError(null);
    setResult(null);
    setSubmitting(true);
    try {
      const res = await apiJson<SubmissionResponse>(
        `/api/app/courses/${encodeURIComponent(slug)}/activities/${encodeURIComponent(activityId)}/submission`,
        { method: "POST", body: JSON.stringify({ payload }) }
      );
      setResult(res);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "We couldn't save your submission. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  if (!auth.entitled) {
    return (
      <section className="card">
        <h1>Access required</h1>
        <p className="muted">This activity is available to active subscribers and district-assigned teacher seats.</p>
        <div className="actions">
          <Link className="button" to="/app/billing">
            Subscribe
          </Link>
          <Link className="button button-secondary" to={`/app/course/${slug}`}>
            Back
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="row page-header">
          <div>
            <h1 className="page-title">{activity?.title ?? "Activity"}</h1>
            <p className="page-meta">{course?.title}</p>
          </div>
          <div className="actions">
            <button className="button button-secondary" onClick={() => nav(-1)}>
              Back
            </button>
            <Link className="button button-secondary" to={`/app/course/${slug}`}>
              Course
            </Link>
          </div>
        </div>

        {loading ? <p className="muted">Loading...</p> : null}
        {error ? <p className="error">{error}</p> : null}
      </section>

      {activity ? (
        <section className="card">
          <p className="lead">{activity.prompt}</p>
          <ActivityForm slug={slug} activity={activity} onSubmit={submit} submitting={submitting} />
          {result ? <ScoreCard result={result} /> : null}
          {result && course ? <PostSubmissionActions slug={slug} course={course} result={result} /> : null}
        </section>
      ) : null}
    </div>
  );
}

function ActivityForm({
  slug,
  activity,
  onSubmit,
  submitting
}: {
  slug: string;
  activity: ActivityContent;
  onSubmit: (p: SubmissionPayload) => void;
  submitting: boolean;
}) {
  switch (activity.rubric.kind) {
    case "reflection":
      if (activity.id === "spiral_apply_reflection") {
        return <SpiralApplyForm slug={slug} activity={activity} onSubmit={onSubmit} submitting={submitting} />;
      }
      return <ReflectionForm activity={activity} onSubmit={onSubmit} submitting={submitting} />;
    case "quiz":
      return <QuizForm activity={activity} onSubmit={onSubmit} submitting={submitting} />;
    case "checklist":
      return <ChecklistForm activity={activity} onSubmit={onSubmit} submitting={submitting} />;
    case "upload":
      return <UploadPlaceholder activity={activity} onSubmit={onSubmit} submitting={submitting} />;
    case "mode_activity":
      return <ModeActivityForm slug={slug} activity={activity} onSubmit={onSubmit} submitting={submitting} />;
    default:
      return null;
  }
}

function ReflectionForm({
  activity,
  onSubmit,
  submitting
}: {
  activity: ActivityContent;
  onSubmit: (p: SubmissionPayload) => void;
  submitting: boolean;
}) {
  const [text, setText] = useState("");
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ kind: "reflection", text });
      }}
    >
      <label className="label">
        Your response
        <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} rows={8} required />
      </label>
      <button className="button" disabled={submitting}>
        {submitting ? "Submitting..." : "Submit"}
      </button>
    </form>
  );
}

function SpiralApplyForm({
  slug,
  activity,
  onSubmit,
  submitting
}: {
  slug: string;
  activity: ActivityContent;
  onSubmit: (p: SubmissionPayload) => void;
  submitting: boolean;
}) {
  const auth = useAuth();
  const aiFeaturesEnabled = auth.aiFeaturesEnabled;
  const storageKey = `spiral_studio:${slug}:${activity.id}`;
  const [draft, setDraft] = useState<SpiralApplyDraft>(() => createDefaultSpiralDraft());
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);

  const selectedTemplate = useMemo(
    () => SPIRAL_TASK_TEMPLATES.find((template) => template.id === draft.guidedTaskId) ?? SPIRAL_TASK_TEMPLATES[0],
    [draft.guidedTaskId]
  );

  const taskText = (draft.lane === "guided" ? selectedTemplate.task : draft.customTask).trim();
  const ethicsLabels = SPIRAL_ETHICS_CHECKS.filter((check) => Boolean(draft.ethicsChecks[check.id])).map((check) => check.label);
  const userTurnCount = draft.chatMessages.filter((turn) => turn.role === "user").length;
  const assistantTurnCount = draft.chatMessages.filter((turn) => turn.role === "assistant").length;
  const hasMinimumTurns = userTurnCount >= 2 && assistantTurnCount >= 2;

  const preProductionComplete =
    taskText.length >= 8 &&
    draft.planModel.trim().length >= 2 &&
    draft.starterPrompt.trim().length >= 12 &&
    draft.expectedResult.trim().length >= 12 &&
    ethicsLabels.length > 0;

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const restored = parseSpiralDraft(window.localStorage.getItem(storageKey));
    if (restored) setDraft(restored);
    setDraftLoaded(true);
  }, [storageKey]);

  React.useEffect(() => {
    if (typeof window === "undefined" || !draftLoaded) return;
    window.localStorage.setItem(storageKey, JSON.stringify(draft));
    setSavedAt(new Date().toISOString());
  }, [draftLoaded, storageKey, draft]);

  const updateDraft = (patch: Partial<SpiralApplyDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const loadTemplateIntoPlan = () => {
    updateDraft({
      planMode: selectedTemplate.suggestedMode,
      starterPrompt: selectedTemplate.starterPrompt,
      expectedResult: selectedTemplate.expectedResult
    });
    setFormError(null);
  };

  const sendChatTurn = async () => {
    setFormError(null);
    setChatError(null);
    if (!aiFeaturesEnabled) {
      setChatError("District policy has disabled AI-assisted chat for this workspace.");
      return;
    }
    const prompt = draft.chatInput.trim();

    if (!preProductionComplete) {
      setFormError("Complete the pre-production plan before using the chat workspace.");
      return;
    }
    if (!prompt) {
      setChatError("Write a prompt before sending.");
      return;
    }

    const priorConversation = draft.chatMessages.map((turn) => ({ role: turn.role, content: turn.content }));
    const userTurn: SpiralChatTurn = {
      role: "user",
      content: prompt,
      at: new Date().toISOString()
    };

    setDraft((prev) => ({
      ...prev,
      chatInput: "",
      chatMessages: [...prev.chatMessages, userTurn]
    }));
    setChatLoading(true);

    try {
      const res = await apiJson<SpiralChatResponse>(
        `/api/app/courses/${encodeURIComponent(slug)}/activities/${encodeURIComponent(activity.id)}/spiral-chat`,
        {
          method: "POST",
          body: JSON.stringify({
            lane: draft.lane,
            task: taskText,
            planModel: draft.planModel.trim(),
            planMode: draft.planMode,
            starterPrompt: draft.starterPrompt.trim(),
            expectedResult: draft.expectedResult.trim(),
            ethicsChecklist: ethicsLabels,
            conversation: priorConversation,
            prompt
          })
        }
      );

      const assistantTurn: SpiralChatTurn = {
        role: "assistant",
        content: res.reply,
        at: new Date().toISOString()
      };

      setDraft((prev) => ({
        ...prev,
        chatMessages: [...prev.chatMessages, assistantTurn],
        chatSource: res.source
      }));
    } catch (err: unknown) {
      setChatError(getErrorMessage(err, "Chat is temporarily unavailable. Please try again."));
    } finally {
      setChatLoading(false);
    }
  };

  const clearDraft = () => {
    if (typeof window !== "undefined") window.localStorage.removeItem(storageKey);
    setDraft(createDefaultSpiralDraft());
    setChatError(null);
    setFormError(null);
    setSavedAt(null);
  };

  const submitStudio = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setChatError(null);

    if (!preProductionComplete) {
      setFormError("Pre-production is incomplete. Fill all required planning fields.");
      return;
    }
    if (aiFeaturesEnabled && !hasMinimumTurns) {
      setFormError("Run at least two user turns and two assistant turns in production before submitting.");
      return;
    }
    if (draft.postDecision === "refine" && draft.postNotes.trim().length < 20) {
      setFormError("Add post-production notes describing what you revised and why.");
      return;
    }
    if (draft.publishOutput.trim().length < 80) {
      setFormError("Describe your final published output in more detail (at least 80 characters).");
      return;
    }
    if (draft.publishEvidence.trim().length < 30) {
      setFormError("Add conversation evidence notes for publish (at least 30 characters).");
      return;
    }
    if (draft.reflectionWorked.trim().length < 30 || draft.reflectionDidNot.trim().length < 30 || draft.reflectionChange.trim().length < 30) {
      setFormError("Complete all reflection fields with specific details (at least 30 characters each).");
      return;
    }

    const submissionText = buildSpiralSubmissionText({ task: taskText, draft, ethicsLabels });
    onSubmit({ kind: "reflection", text: submissionText });
  };

  return (
    <form className="form spiral-studio" onSubmit={submitStudio}>
      <div className="card-inset">
        <h3>Task Setup</h3>
        <label className="label">
          Choose lane
          <select
            className="input"
            value={draft.lane}
            onChange={(event) => {
              const lane = event.target.value as SpiralLane;
              updateDraft({ lane });
            }}
          >
            <option value="guided">Guided task</option>
            <option value="self_directed">My real task</option>
          </select>
        </label>

        {draft.lane === "guided" ? (
          <div className="spiral-guided-grid">
            <label className="label">
              Guided task
              <select
                className="input"
                value={draft.guidedTaskId}
                onChange={(event) => updateDraft({ guidedTaskId: event.target.value })}
              >
                {SPIRAL_TASK_TEMPLATES.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.title}
                  </option>
                ))}
              </select>
            </label>
            <p className="muted">{selectedTemplate.task}</p>
            <div className="actions">
              <button type="button" className="button button-secondary" onClick={loadTemplateIntoPlan}>
                Load Template Into Plan
              </button>
            </div>
          </div>
        ) : (
          <label className="label">
            My real task
            <textarea
              className="textarea"
              rows={3}
              value={draft.customTask}
              onChange={(event) => updateDraft({ customTask: event.target.value })}
              placeholder="Describe the real task you want to complete with AI."
              required
            />
          </label>
        )}
      </div>

      <div className="card-inset">
        <h3>Pre-Production Plan</h3>
        <div className="spiral-pre-grid">
          <label className="label">
            AI model
            <input
              className="input"
              value={draft.planModel}
              onChange={(event) => updateDraft({ planModel: event.target.value })}
              placeholder="Example: gpt-4o-mini"
              required
            />
          </label>
          <label className="label">
            AI mode
            <select
              className="input"
              value={draft.planMode}
              onChange={(event) => updateDraft({ planMode: event.target.value as ModeKey })}
            >
              {MODE_KEYS.map((mode) => (
                <option key={mode} value={mode}>
                  {MODE_META[mode].label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="label">
          Starter prompt
          <textarea
            className="textarea"
            rows={4}
            value={draft.starterPrompt}
            onChange={(event) => updateDraft({ starterPrompt: event.target.value })}
            placeholder="Write the first prompt you plan to send."
            required
          />
        </label>

        <label className="label">
          Expected result
          <textarea
            className="textarea"
            rows={3}
            value={draft.expectedResult}
            onChange={(event) => updateDraft({ expectedResult: event.target.value })}
            placeholder="Describe what good output should look like."
            required
          />
        </label>

        <div>
          <p className="label">Ethics and data checklist</p>
          <div className="spiral-checklist">
            {SPIRAL_ETHICS_CHECKS.map((check) => (
              <label key={check.id} className="radio">
                <input
                  type="checkbox"
                  checked={Boolean(draft.ethicsChecks[check.id])}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      ethicsChecks: { ...prev.ethicsChecks, [check.id]: event.target.checked }
                    }))
                  }
                />
                <span>{check.label}</span>
              </label>
            ))}
          </div>
        </div>

        <label className="label">
          Additional ethics notes (optional)
          <textarea
            className="textarea"
            rows={2}
            value={draft.ethicsNotes}
            onChange={(event) => updateDraft({ ethicsNotes: event.target.value })}
          />
        </label>

        <p className="muted">
          Plan status: {preProductionComplete ? "Complete" : "Incomplete"}
        </p>
      </div>

      <div className="card-inset">
        <h3>Production Workspace</h3>
        <p className="muted">
          Run guided prompt turns inside this platform. Minimum before submit: 2 user turns and 2 assistant turns.
        </p>
        {!aiFeaturesEnabled ? (
          <p className="muted">AI-assisted chat is disabled by your district policy. You can continue manually in the rest of this activity.</p>
        ) : null}
        {draft.chatSource ? (
          <p className="muted">
            Chat source: {draft.chatSource === "openai" ? "Live model" : "Local fallback"}
          </p>
        ) : null}

        <div className="spiral-chat-log">
          {draft.chatMessages.length === 0 ? (
            <p className="muted">No chat turns yet. Start with your starter prompt or a revised prompt.</p>
          ) : (
            draft.chatMessages.map((turn, idx) => (
              <div key={`${turn.at}-${idx}`} className={`spiral-chat-turn spiral-chat-turn-${turn.role}`}>
                <p className="spiral-chat-role">
                  {turn.role === "user" ? "You" : "AI"} • {new Date(turn.at).toLocaleTimeString()}
                </p>
                <p>{turn.content}</p>
              </div>
            ))
          )}
        </div>

        <label className="label">
          Prompt input
          <textarea
            className="textarea"
            rows={3}
            value={draft.chatInput}
            onChange={(event) => updateDraft({ chatInput: event.target.value })}
            placeholder="Type the next prompt you want to test."
            disabled={chatLoading || submitting || !aiFeaturesEnabled}
          />
        </label>
        <div className="actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={() => void sendChatTurn()}
            disabled={chatLoading || submitting || !aiFeaturesEnabled}
          >
            {chatLoading ? "Sending..." : "Send Prompt"}
          </button>
        </div>
        <p className="muted">
          Turn count: user {userTurnCount} / assistant {assistantTurnCount}
        </p>
        {chatError ? <p className="error">{chatError}</p> : null}
      </div>

      <div className="card-inset">
        <h3>Post-Production</h3>
        <div className="stack">
          <label className="radio">
            <input
              type="radio"
              name="spiral-post-decision"
              checked={draft.postDecision === "ready"}
              onChange={() => updateDraft({ postDecision: "ready" })}
            />
            <span>Ready to finalize</span>
          </label>
          <label className="radio">
            <input
              type="radio"
              name="spiral-post-decision"
              checked={draft.postDecision === "refine"}
              onChange={() => updateDraft({ postDecision: "refine" })}
            />
            <span>Needs more iteration</span>
          </label>
        </div>
        <label className="label">
          Post-production notes
          <textarea
            className="textarea"
            rows={3}
            value={draft.postNotes}
            onChange={(event) => updateDraft({ postNotes: event.target.value })}
            placeholder="Describe how you finalized or refined the output."
          />
        </label>
      </div>

      <div className="card-inset">
        <h3>Publish</h3>
        <label className="label">
          Final output summary
          <textarea
            className="textarea"
            rows={4}
            value={draft.publishOutput}
            onChange={(event) => updateDraft({ publishOutput: event.target.value })}
            placeholder="Describe what you turned in or finalized."
            required
          />
        </label>
        <label className="label">
          Conversation evidence notes
          <textarea
            className="textarea"
            rows={3}
            value={draft.publishEvidence}
            onChange={(event) => updateDraft({ publishEvidence: event.target.value })}
            placeholder="Explain what conversation evidence you included."
            required
          />
        </label>
      </div>

      <div className="card-inset">
        <h3>Reflect</h3>
        <label className="label">
          What worked
          <textarea
            className="textarea"
            rows={3}
            value={draft.reflectionWorked}
            onChange={(event) => updateDraft({ reflectionWorked: event.target.value })}
            required
          />
        </label>
        <label className="label">
          What did not work
          <textarea
            className="textarea"
            rows={3}
            value={draft.reflectionDidNot}
            onChange={(event) => updateDraft({ reflectionDidNot: event.target.value })}
            required
          />
        </label>
        <label className="label">
          What you would change next time
          <textarea
            className="textarea"
            rows={3}
            value={draft.reflectionChange}
            onChange={(event) => updateDraft({ reflectionChange: event.target.value })}
            required
          />
        </label>
      </div>

      {savedAt ? <p className="muted">Draft autosaved at {new Date(savedAt).toLocaleTimeString()}.</p> : null}
      {formError ? <p className="error">{formError}</p> : null}

      <div className="actions">
        <button type="button" className="button button-secondary" onClick={clearDraft} disabled={submitting || chatLoading}>
          Reset Studio
        </button>
        <button className="button" disabled={submitting || chatLoading}>
          {submitting ? "Submitting..." : "Submit Activity"}
        </button>
      </div>
    </form>
  );
}

function QuizForm({
  activity,
  onSubmit,
  submitting
}: {
  activity: ActivityContent;
  onSubmit: (p: SubmissionPayload) => void;
  submitting: boolean;
}) {
  const quiz = activity.rubric.kind === "quiz" ? activity.rubric : null;
  const isCompetencySortingLab = activity.id === "competencies_sorting_lab";
  const isCoreIntroQuiz = activity.id === "competencies_quiz";
  const isModesIntroQuiz = activity.id === "modes_primer_check";
  const isLiteracyQuiz = activity.id === "literacy_quiz";
  const isSpiralIntroQuiz = activity.id === "spiral_intro_quiz";
  const shouldGateQuiz = isModesIntroQuiz || isLiteracyQuiz || isSpiralIntroQuiz;
  const [quizVisible, setQuizVisible] = useState(!shouldGateQuiz);
  const [selectedLiteracySectionId, setSelectedLiteracySectionId] = useState<string>(AI_LITERACY_SECTIONS[0].id);
  const [completedLiteracySectionIds, setCompletedLiteracySectionIds] = useState<string[]>([]);
  const [selectedCoreIntroId, setSelectedCoreIntroId] = useState<string>(CORE_COMPETENCY_INTRO_SECTIONS[0].id);
  const [viewedCoreIntroSectionIds, setViewedCoreIntroSectionIds] = useState<string[]>([CORE_COMPETENCY_INTRO_SECTIONS[0].id]);
  const [coreIntroQuizVisible, setCoreIntroQuizVisible] = useState(false);
  const [selectedModesIntroId, setSelectedModesIntroId] = useState<ModeKey>(MODES_INTRO_SECTIONS[0].id);
  const [viewedModesIntroIds, setViewedModesIntroIds] = useState<ModeKey[]>([MODES_INTRO_SECTIONS[0].id]);
  const [selectedSpiralSectionId, setSelectedSpiralSectionId] = useState<string>(SPIRAL_INTRO_SECTIONS[0].id);
  const [completedSpiralSectionIds, setCompletedSpiralSectionIds] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  if (!quiz) return null;
  if (isCompetencySortingLab) {
    return (
      <CompetencySortingGameForm
        onSubmit={onSubmit}
        submitting={submitting}
        questions={quiz.questions}
        passingScorePercent={quiz.passingScorePercent}
      />
    );
  }

  React.useEffect(() => {
    const gate =
      activity.id === "modes_primer_check" || activity.id === "literacy_quiz" || activity.id === "spiral_intro_quiz";
    setQuizVisible(!gate);
    setSelectedLiteracySectionId(AI_LITERACY_SECTIONS[0].id);
    setCompletedLiteracySectionIds([]);
    setSelectedCoreIntroId(CORE_COMPETENCY_INTRO_SECTIONS[0].id);
    setViewedCoreIntroSectionIds([CORE_COMPETENCY_INTRO_SECTIONS[0].id]);
    setCoreIntroQuizVisible(false);
    setSelectedModesIntroId(MODES_INTRO_SECTIONS[0].id);
    setViewedModesIntroIds([MODES_INTRO_SECTIONS[0].id]);
    setSelectedSpiralSectionId(SPIRAL_INTRO_SECTIONS[0].id);
    setCompletedSpiralSectionIds([]);
    setAnswers({});
  }, [activity.id]);

  const selectedCoreIntroSection =
    CORE_COMPETENCY_INTRO_SECTIONS.find((section) => section.id === selectedCoreIntroId) ?? CORE_COMPETENCY_INTRO_SECTIONS[0];
  const coreIntroAllSectionsViewed = CORE_COMPETENCY_INTRO_SECTIONS.every((section) =>
    viewedCoreIntroSectionIds.includes(section.id)
  );
  const selectedModesIntroSection =
    MODES_INTRO_SECTIONS.find((section) => section.id === selectedModesIntroId) ?? MODES_INTRO_SECTIONS[0];
  const allModesIntroViewed = MODES_INTRO_SECTIONS.every((section) => viewedModesIntroIds.includes(section.id));

  if (!quizVisible) {
    if (isLiteracyQuiz) {
      const selectedSection =
        AI_LITERACY_SECTIONS.find((section) => section.id === selectedLiteracySectionId) ?? AI_LITERACY_SECTIONS[0];
      const literacySectionIds = AI_LITERACY_SECTIONS.map((section) => section.id);
      const sectionIndex = Math.max(0, literacySectionIds.indexOf(selectedSection.id));
      const isLastSection = sectionIndex === literacySectionIds.length - 1;
      const allPreviousCompleted = literacySectionIds
        .slice(0, sectionIndex)
        .every((id) => completedLiteracySectionIds.includes(id));

      const markSectionCompleted = (sectionId: string) => {
        setCompletedLiteracySectionIds((prev) => (prev.includes(sectionId) ? prev : [...prev, sectionId]));
      };

      return (
        <div className="stack">
          <div className="card-inset">
            <h3>AI Literacy Intro</h3>
            <p className="muted">
              AI literacy means understanding a few foundational ideas that ground how you use and augment with AI.
            </p>
            <div className="literacy-section-buttons">
              {AI_LITERACY_SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  className={`button button-secondary literacy-section-button ${
                    selectedSection.id === section.id ? "literacy-section-button-active" : ""
                  }`}
                  onClick={() => setSelectedLiteracySectionId(section.id)}
                >
                  <span className="literacy-section-icon">{section.icon}</span>
                  <span>{section.title}</span>
                  {completedLiteracySectionIds.includes(section.id) ? <span className="literacy-section-complete">Done</span> : null}
                </button>
              ))}
            </div>
            <div className="literacy-section-panel">
              <h4>{selectedSection.title}</h4>
              <p className="muted">{selectedSection.text}</p>
              <ul className="literacy-section-points">
                {selectedSection.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              {selectedSection.id === "definition" ? <WhatIsAiFillBlanksGame /> : null}
              {selectedSection.id === "history" ? <AiHistoryTimelineGame /> : null}
              {selectedSection.id === "how_ai_works" ? <HowAiWorksProcessWalkthrough /> : null}
              {selectedSection.id === "how_ai_works" ? <HowAiWorksTokenizerDemo /> : null}
              {selectedSection.id === "applications" ? <AiApplicationsMatchingGame /> : null}
              <div className="actions literacy-proceed-actions">
                {!isLastSection ? (
                  <button
                    type="button"
                    className="button"
                    onClick={() => {
                      markSectionCompleted(selectedSection.id);
                      setSelectedLiteracySectionId(literacySectionIds[sectionIndex + 1]);
                    }}
                  >
                    Complete & proceed
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button"
                    disabled={!allPreviousCompleted}
                    onClick={() => {
                      const completedNext = new Set([...completedLiteracySectionIds, selectedSection.id]);
                      const allComplete = literacySectionIds.every((id) => completedNext.has(id));
                      if (!allComplete) return;
                      markSectionCompleted(selectedSection.id);
                      setQuizVisible(true);
                    }}
                  >
                    Complete & take checkpoint quiz
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (isModesIntroQuiz) {
      return (
        <div className="stack">
          <div className="card-inset">
            <h3>AI Modes Intro</h3>
            <p className="muted">
              AI Modes are intentional mindsets the human directs based on the task in front of them and what they need.
            </p>
            <div className="core-intro-tabs">
              {MODES_INTRO_SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  className={`button button-secondary core-intro-tab ${
                    selectedModesIntroId === section.id ? "core-intro-tab-active" : ""
                  }`}
                  onClick={() => {
                    setSelectedModesIntroId(section.id);
                    setViewedModesIntroIds((prev) => (prev.includes(section.id) ? prev : [...prev, section.id]));
                  }}
                >
                  {section.shortTitle}
                </button>
              ))}
            </div>
            <div className="modes-intro-detail">
              <h4>{selectedModesIntroSection.title}</h4>
              <p className="muted">{selectedModesIntroSection.intro}</p>
              <div className="modes-intro-panel-grid">
                {selectedModesIntroSection.panels.map((panel) => (
                  <article key={`${selectedModesIntroSection.id}-${panel.heading}`} className="modes-intro-panel-card">
                    <h5>{panel.heading}</h5>
                    <p className="muted">{panel.body}</p>
                  </article>
                ))}
              </div>
              <p className="muted">
                Reviewed {viewedModesIntroIds.length}/{MODES_INTRO_SECTIONS.length} modes.
              </p>
            </div>
          </div>
          <div className="actions">
            <button type="button" className="button" onClick={() => setQuizVisible(true)} disabled={!allModesIntroViewed}>
              Take the quiz
            </button>
          </div>
        </div>
      );
    }

    if (isSpiralIntroQuiz) {
      const selectedSection =
        SPIRAL_INTRO_SECTIONS.find((section) => section.id === selectedSpiralSectionId) ?? SPIRAL_INTRO_SECTIONS[0];
      const spiralSectionIds = SPIRAL_INTRO_SECTIONS.map((section) => section.id);
      const sectionIndex = Math.max(0, spiralSectionIds.indexOf(selectedSection.id));
      const isLastSection = sectionIndex === spiralSectionIds.length - 1;
      const allPreviousCompleted = spiralSectionIds
        .slice(0, sectionIndex)
        .every((id) => completedSpiralSectionIds.includes(id));

      const markSectionCompleted = (sectionId: string) => {
        setCompletedSpiralSectionIds((prev) => (prev.includes(sectionId) ? prev : [...prev, sectionId]));
      };

      return (
        <div className="stack">
          <div className="card-inset">
            <h3>Intro to Production Spiral</h3>
            <p className="muted">
              The Production Spiral is a repeatable workflow for planning, prompting, refining, publishing, and reflecting.
            </p>
            <div className="literacy-section-buttons">
              {SPIRAL_INTRO_SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  className={`button button-secondary literacy-section-button ${
                    selectedSection.id === section.id ? "literacy-section-button-active" : ""
                  }`}
                  onClick={() => setSelectedSpiralSectionId(section.id)}
                >
                  <span className="literacy-section-icon">{section.icon}</span>
                  <span>{section.title}</span>
                  {completedSpiralSectionIds.includes(section.id) ? <span className="literacy-section-complete">Done</span> : null}
                </button>
              ))}
            </div>
            <div className="literacy-section-panel">
              <h4>{selectedSection.title}</h4>
              <p className="muted">{selectedSection.text}</p>
              <ul className="literacy-section-points">
                {selectedSection.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <div className="actions literacy-proceed-actions">
                {!isLastSection ? (
                  <button
                    type="button"
                    className="button"
                    onClick={() => {
                      markSectionCompleted(selectedSection.id);
                      setSelectedSpiralSectionId(spiralSectionIds[sectionIndex + 1]);
                    }}
                  >
                    Complete & proceed
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button"
                    disabled={!allPreviousCompleted}
                    onClick={() => {
                      const completedNext = new Set([...completedSpiralSectionIds, selectedSection.id]);
                      const allComplete = spiralSectionIds.every((id) => completedNext.has(id));
                      if (!allComplete) return;
                      markSectionCompleted(selectedSection.id);
                      setQuizVisible(true);
                    }}
                  >
                    Complete & take checkpoint quiz
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="actions">
        <button type="button" className="button" onClick={() => setQuizVisible(true)}>
          Take the quiz
        </button>
      </div>
    );
  }

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ kind: "quiz", answers });
      }}
    >
      {isCoreIntroQuiz ? (
        <div className="card-inset">
          <h3>Core Competencies Intro</h3>
          <p className="muted">
            These competencies are your foundation for responsible, effective AI use. Review each one, then complete the mini
            quiz below.
          </p>
          <div className="core-intro-tabs">
            {CORE_COMPETENCY_INTRO_SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                className={`button button-secondary core-intro-tab ${
                  selectedCoreIntroId === section.id ? "core-intro-tab-active" : ""
                }`}
                onClick={() => {
                  setSelectedCoreIntroId(section.id);
                  setViewedCoreIntroSectionIds((prev) => (prev.includes(section.id) ? prev : [...prev, section.id]));
                }}
              >
                {section.title}
              </button>
            ))}
          </div>
          <div className="core-intro-detail">
            <h4>{selectedCoreIntroSection.title}</h4>
            <p className="muted">{selectedCoreIntroSection.text}</p>
            <ul className="core-intro-points">
              {selectedCoreIntroSection.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <p className="muted">
              Reviewed {viewedCoreIntroSectionIds.length}/{CORE_COMPETENCY_INTRO_SECTIONS.length} competencies.
            </p>
            <div className="actions">
              <button
                type="button"
                className="button"
                disabled={!coreIntroAllSectionsViewed}
                onClick={() => setCoreIntroQuizVisible(true)}
              >
                Take mini quiz
              </button>
            </div>
            {!coreIntroAllSectionsViewed ? (
              <p className="muted">Click through each competency tab to unlock the mini quiz.</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {!isCoreIntroQuiz || coreIntroQuizVisible ? (
        <>
          <div className="stack">
            {quiz.questions.map((q) => (
              <fieldset key={q.id} className="fieldset">
                <legend className="legend">{q.prompt}</legend>
                <div className="stack">
                  {q.choices.map((choice, idx) => (
                    <label key={idx} className="radio">
                      <input
                        type="radio"
                        name={q.id}
                        checked={answers[q.id] === idx}
                        onChange={() => setAnswers((a) => ({ ...a, [q.id]: idx }))}
                        required
                      />
                      <span>{choice}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          <button className="button" disabled={submitting}>
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </>
      ) : null}
    </form>
  );
}

function ChecklistForm({
  activity,
  onSubmit,
  submitting
}: {
  activity: ActivityContent;
  onSubmit: (p: SubmissionPayload) => void;
  submitting: boolean;
}) {
  const rubric = activity.rubric.kind === "checklist" ? activity.rubric : null;
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const checkedItemIds = useMemo(() => Object.keys(checked).filter((k) => checked[k]), [checked]);

  if (!rubric) return null;

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ kind: "checklist", checkedItemIds });
      }}
    >
      <p className="muted">Required items: {rubric.requiredItemIds.join(", ")}</p>
      <div className="stack">
        {rubric.requiredItemIds.map((id) => (
          <label key={id} className="radio">
            <input
              type="checkbox"
              checked={Boolean(checked[id])}
              onChange={(e) => setChecked((c) => ({ ...c, [id]: e.target.checked }))}
            />
            <span>{id}</span>
          </label>
        ))}
      </div>
      <button className="button" disabled={submitting}>
        {submitting ? "Submitting..." : "Submit"}
      </button>
    </form>
  );
}

function UploadPlaceholder({
  onSubmit,
  submitting
}: {
  activity: ActivityContent;
  onSubmit: (p: SubmissionPayload) => void;
  submitting: boolean;
}) {
  const [fileKey, setFileKey] = useState("");
  const [originalFilename, setOriginalFilename] = useState("");
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        // v1: file upload is not wired; this is a placeholder so the rubric can be exercised.
        onSubmit({ kind: "upload", fileKey, originalFilename });
      }}
    >
      <p className="muted">Upload activities are not wired in v1. This is a placeholder payload.</p>
      <label className="label">
        fileKey
        <input className="input" value={fileKey} onChange={(e) => setFileKey(e.target.value)} />
      </label>
      <label className="label">
        originalFilename
        <input className="input" value={originalFilename} onChange={(e) => setOriginalFilename(e.target.value)} />
      </label>
      <button className="button" disabled={submitting}>
        {submitting ? "Submitting..." : "Submit"}
      </button>
    </form>
  );
}

function ModeActivityForm({
  slug,
  activity,
  onSubmit,
  submitting
}: {
  slug: string;
  activity: ActivityContent;
  onSubmit: (p: SubmissionPayload) => void;
  submitting: boolean;
}) {
  const auth = useAuth();
  const aiFeaturesEnabled = auth.aiFeaturesEnabled;
  const rubric = activity.rubric.kind === "mode_activity" ? activity.rubric : null;
  const scenarios = rubric?.scenarios ?? [];

  const [scenarioId, setScenarioId] = useState<string>(scenarios[0]?.id ?? "");
  const [selectedMode, setSelectedMode] = useState<ModeAnswer | null>(null);
  const [lockedMode, setLockedMode] = useState<ModeKey | null>(null);
  const [modeFeedback, setModeFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [answerLog, setAnswerLog] = useState<Array<{ scenarioId: string; selectedMode: ModeAnswer; locked: boolean; at: string }>>([]);
  const [prompt, setPrompt] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [analysisRuns, setAnalysisRuns] = useState(0);
  const [analysis, setAnalysis] = useState<PromptAnalysis | null>(null);
  const [analysisSource, setAnalysisSource] = useState<"api_hybrid" | "local_fallback" | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [copied, setCopied] = useState(false);

  const currentScenario = useMemo(() => scenarios.find((scenario) => scenario.id === scenarioId) ?? scenarios[0] ?? null, [scenarioId, scenarios]);
  const resolvedMode = lockedMode ?? selectedMode ?? currentScenario?.correctMode ?? "thought_partner";
  const topic = (currentScenario?.text ?? "").trim();
  const localAnalyzer = useMemo(() => analyzePromptForMode(prompt, resolvedMode, topic), [prompt, resolvedMode, topic]);
  const analyzer = analysis ?? localAnalyzer;
  const showingAnalysis = analysisRuns > 0;
  const showingRewrite = analysisRuns >= 2 && Boolean(analyzer.revisedPrompt);
  const modeLocked = lockedMode !== null;

  if (!rubric) return null;

  const clearAnalysisSource = () => {
    setAnalysis(null);
    setAnalysisSource(null);
    setAnalysisError(null);
  };

  const resetPromptStage = () => {
    setPrompt("");
    setFormError(null);
    setAnalysisRuns(0);
    clearAnalysisSource();
  };

  const pickAnotherTask = () => {
    if (scenarios.length === 0) return;
    const current = currentScenario?.id;
    const candidates = scenarios.filter((scenario) => scenario.id !== current);
    const next = (candidates.length > 0 ? candidates : scenarios)[Math.floor(Math.random() * (candidates.length > 0 ? candidates.length : scenarios.length))];
    setScenarioId(next.id);
    setSelectedMode(null);
    setLockedMode(null);
    setModeFeedback(null);
    resetPromptStage();
  };

  const checkModeSelection = () => {
    if (!currentScenario) {
      setModeFeedback({ kind: "error", text: "No task is loaded." });
      return;
    }
    if (!selectedMode) {
      setModeFeedback({ kind: "error", text: "Select a mode first." });
      return;
    }

    const correct = selectedMode === currentScenario.correctMode;
    setAnswerLog((prev) => [
      ...prev,
      {
        scenarioId: currentScenario.id,
        selectedMode,
        locked: correct,
        at: new Date().toISOString()
      }
    ]);

    if (correct) {
      setLockedMode(selectedMode);
      setModeFeedback({ kind: "success", text: "Correct mode selected. Prompt workshop unlocked." });
      setFormError(null);
      return;
    }

    setModeFeedback({ kind: "error", text: "Not quite. Try again." });
  };

  const analyzePrompt = async () => {
    setFormError(null);
    setAnalysisError(null);
    if (!aiFeaturesEnabled) {
      setAnalysis(localAnalyzer);
      setAnalysisSource("local_fallback");
      setAnalysisError("District policy has disabled AI-assisted analysis. Showing local feedback.");
      setAnalysisRuns((runs) => runs + 1);
      return;
    }
    if (!currentScenario || !modeLocked || !lockedMode) {
      setFormError("Choose the correct mode for the task first.");
      return;
    }
    if (!prompt.trim()) {
      setFormError("Write a prompt before analyzing.");
      return;
    }

    const nextAttempt = analysisRuns + 1;
    setAnalysisRuns(nextAttempt);
    setAnalyzing(true);

    try {
      const scenarioAnswers: Record<string, ModeKey> = { [currentScenario.id]: lockedMode };
      const payload: ModeActivitySubmissionPayload = {
        kind: "mode_activity",
        topic,
        promptMode: lockedMode,
        prompt: prompt.trim(),
        scenarioAnswers,
        answerLog
      };

      const res = await apiJson<PromptAnalysisResponse>(
        `/api/app/courses/${encodeURIComponent(slug)}/activities/${encodeURIComponent(activity.id)}/prompt-analysis`,
        {
          method: "POST",
          body: JSON.stringify({ payload, attemptNumber: nextAttempt })
        }
      );

      setAnalysis(res.analysis);
      setAnalysisSource(res.source === "hybrid" ? "api_hybrid" : "local_fallback");
    } catch (err: unknown) {
      setAnalysis(localAnalyzer);
      setAnalysisSource("local_fallback");
      setAnalysisError(getErrorMessage(err, "Analysis API unavailable. Showing local feedback."));
    } finally {
      setAnalyzing(false);
    }
  };

  const submitModeActivity = () => {
    setFormError(null);
    if (!currentScenario || !modeLocked || !lockedMode) {
      setFormError("Choose the correct mode for the task before submitting.");
      return;
    }
    if (!prompt.trim()) {
      setFormError("Write a prompt before submitting.");
      return;
    }
    const scenarioAnswers: Record<string, ModeKey> = { [currentScenario.id]: lockedMode };

    onSubmit({
      kind: "mode_activity",
      topic,
      promptMode: lockedMode,
      prompt: prompt.trim(),
      scenarioAnswers,
      answerLog
    });
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="form">
      <div className="card-inset">
        <h3>Mode Task</h3>
        <p className="muted">
          Choose the best mode for this task. Once correct, your mode is locked for the prompt workshop.
        </p>
        {currentScenario ? (
          <div className="stack">
            <p><strong>Task:</strong> {currentScenario.text}</p>
            <div className="modes-grid">
              {MODE_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`mode-option ${selectedMode === key ? "mode-option-selected" : ""}`}
                  disabled={modeLocked}
                  onClick={() => setSelectedMode(key)}
                >
                  <span className="mode-option-title">{MODE_META[key].label}</span>
                  <span className="mode-option-subtitle">{MODE_META[key].blurb}</span>
                </button>
              ))}
            </div>

            <div className="actions">
              <button type="button" className="button button-secondary" disabled={modeLocked || !selectedMode} onClick={checkModeSelection}>
                Check Mode
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={modeLocked || scenarios.length <= 1}
                onClick={pickAnotherTask}
              >
                New Task
              </button>
            </div>

            {modeFeedback ? (
              <p className={modeFeedback.kind === "success" ? "success" : "error"}>
                {modeFeedback.text}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="error">No task scenarios configured.</p>
        )}
      </div>

      <div className="card-inset">
        <h3>Prompt Workspace</h3>
        {!modeLocked ? <p className="muted">Unlock this section by selecting the correct mode above.</p> : null}
        {!aiFeaturesEnabled ? (
          <p className="muted">AI-assisted analysis is disabled by district policy. Local rubric feedback will still appear.</p>
        ) : null}

        <label className="label">
          Selected mode
          <input className="input" value={modeLocked && lockedMode ? MODE_META[lockedMode].label : "Not locked yet"} readOnly />
        </label>

        <label className="label">
          Your prompt
          <textarea
            className="textarea"
            rows={6}
            value={prompt}
            disabled={!modeLocked}
            onChange={(e) => {
              clearAnalysisSource();
              setPrompt(e.target.value);
            }}
            placeholder="Write the prompt you would actually use for this mode."
          />
        </label>

        <div className="actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={() => void analyzePrompt()}
            disabled={analyzing || submitting || !modeLocked}
          >
            {analyzing ? "Analyzing..." : "Analyze Prompt"}
          </button>
          <button type="button" className="button button-secondary" onClick={() => void copyPrompt()} disabled={!modeLocked}>
            {copied ? "Copied" : "Copy Prompt"}
          </button>
        </div>
        {analysisError ? <p className="muted">{analysisError}</p> : null}

        {showingAnalysis ? (
          <div className="card-inset">
            {analysisSource ? (
              <p className="muted">{analysisSource === "api_hybrid" ? "Hybrid feedback (rules + LLM)." : "Local fallback feedback."}</p>
            ) : null}
            <p className="muted">
              {`Score ${analyzer.score}/10`}
            </p>
            {analyzer.reason ? <p className="muted">{analyzer.reason}</p> : null}
            {analyzer.suggestions.length > 0 ? (
              <div>
                <p className="muted">Suggestions:</p>
                <ul>
                  {analyzer.suggestions.map((suggestion, index) => (
                    <li key={`${index}-${suggestion}`}>{suggestion}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {analysisRuns < 2 ? <p className="muted">Run Analyze Prompt a second time to get an ideal revised prompt.</p> : null}

            {showingRewrite ? (
              <div>
                <p className="muted">Ideal revised prompt:</p>
                <pre className="pre">{analyzer.revisedPrompt}</pre>
              </div>
            ) : analysisRuns >= 2 ? (
              <p className="muted">Revised prompt unavailable on this run. Try Analyze Prompt again.</p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="card-inset">
        <h3>Attempt Log</h3>
        {answerLog.length === 0 ? (
          <p className="muted">No attempts yet.</p>
        ) : (
          <div className="list">
            {answerLog.map((entry, index) => (
              <div key={`${entry.scenarioId}-${index}`} className="list-item">
                <div className="list-item-title">
                  {entry.scenarioId} • {MODE_META[entry.selectedMode].label} • {entry.locked ? "correct" : "retry"}
                </div>
                <div className="list-item-subtitle">{new Date(entry.at).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {formError ? <p className="error">{formError}</p> : null}
      <button type="button" className="button" disabled={submitting || !modeLocked} onClick={submitModeActivity}>
        {submitting ? "Submitting..." : "Submit Activity"}
      </button>
    </div>
  );
}

function PostSubmissionActions({
  slug,
  course,
  result
}: {
  slug: string;
  course: CourseContent;
  result: SubmissionResponse;
}) {
  const nav = useNavigate();
  const nextActivity = useMemo(() => {
    const orderedActivities = course.modules.flatMap((module) => module.activities);
    const currentIndex = orderedActivities.findIndex((activity) => activity.id === result.activityId);
    if (currentIndex < 0) return null;

    const completed = new Set(result.progress.completedActivityIds);
    for (let index = currentIndex + 1; index < orderedActivities.length; index += 1) {
      const candidate = orderedActivities[index];
      if (!completed.has(candidate.id) && candidate.id !== result.activityId) return candidate;
    }
    // If everything ahead is complete, allow jumping to the first remaining required item.
    for (const candidate of orderedActivities) {
      if (!completed.has(candidate.id) && candidate.id !== result.activityId) return candidate;
    }
    return null;
  }, [course, result]);

  return (
    <div className="actions">
      {nextActivity ? (
        <button
          type="button"
          className="button"
          onClick={() => {
            nav(`/app/course/${encodeURIComponent(slug)}/activity/${encodeURIComponent(nextActivity.id)}`);
          }}
        >
          Continue to next required activity
        </button>
      ) : null}
      <Link className="button button-secondary" to={`/app/course/${slug}`}>
        Back to course map
      </Link>
    </div>
  );
}

function ScoreCard({ result }: { result: SubmissionResponse }) {
  const passed = result.score.passed;
  const modeDetails = readModeScoreDetails(result.score);

  return (
    <div className="card-inset">
      <h3>Result</h3>
      <p>
        <span className={`pill ${passed ? "pill-success" : "pill-warning"}`}>{passed ? "Passed" : "Try again"}</span>
        <span className="pill pill-outline">Score {result.score.scorePercent}%</span>
      </p>
      {!modeDetails ? (
        <p className="muted">{passed ? "Checkpoint complete. Keep moving to the next activity." : "Review and retry to pass this activity."}</p>
      ) : null}

      {modeDetails ? (
        <div className="stack">
          <p className="muted">
            Scenario accuracy: {modeDetails.firstChoiceCorrect}/{modeDetails.scenarioTotal} ({modeDetails.firstChoicePercent}%)
          </p>
          <p className="muted">Prompt quality: {modeDetails.promptScore}/10</p>
          {modeDetails.promptReason ? <p className="muted">{modeDetails.promptReason}</p> : null}
          {modeDetails.promptAnalysisSource ? (
            <p className="muted">
              Source: {modeDetails.promptAnalysisSource === "hybrid" ? "Hybrid (rules + LLM)" : "Local fallback"}
            </p>
          ) : null}
          {modeDetails.promptSuggestions.length > 0 ? (
            <div>
              <p className="muted">Suggestions:</p>
              <ul>
                {modeDetails.promptSuggestions.slice(0, 3).map((suggestion, index) => (
                  <li key={`${index}-${suggestion}`}>{suggestion}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {modeDetails.promptRevisedPrompt ? (
            <div>
              <p className="muted">Ideal revised prompt:</p>
              <pre className="pre">{modeDetails.promptRevisedPrompt}</pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
