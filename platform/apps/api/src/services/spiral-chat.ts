import type { ModeKey } from "@aipf/core";

import type { Config } from "../config.js";

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

type OpenAiChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
};

export type SpiralLane = "guided" | "self_directed";

export type SpiralChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type SpiralChatInput = {
  lane: SpiralLane;
  task: string;
  planModel: string;
  planMode: ModeKey;
  starterPrompt: string;
  expectedResult: string;
  ethicsChecklist: string[];
  conversation: SpiralChatMessage[];
  prompt: string;
};

export type SpiralChatResult = {
  reply: string;
  source: "openai" | "local_fallback";
  llmError: string | null;
};

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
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

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}...`;
}

function modeNudge(mode: ModeKey): string {
  switch (mode) {
    case "thought_partner":
      return "Generate 3 options with tradeoffs and then recommend one.";
    case "tutor":
      return "Explain step by step and include one quick knowledge check.";
    case "evaluator":
      return "Judge against criteria and give prioritized improvements.";
    case "tool":
      return "Produce a concrete, formatted deliverable that can be used immediately.";
    case "simulator":
      return "Use turn-taking role-play with realistic follow-up questions.";
    default:
      return "Stay aligned to the selected mode and task outcome.";
  }
}

function buildFallbackReply(input: SpiralChatInput): string {
  return [
    "Local fallback is active for this chat turn (live model unavailable).",
    `Task focus: ${truncate(input.task, 220)}`,
    `Mode focus: ${modeNudge(input.planMode)}`,
    "Use this next-step pattern:",
    `1) Draft response: answer this prompt directly: "${truncate(input.prompt, 260)}"`,
    "2) Self-check: compare the draft to your expected result and ethics/data checklist.",
    "3) Next prompt to try: \"Revise your previous response to better match my expected result. Keep what works, fix what is weak, and explain your key changes in 3 bullets.\""
  ].join("\n");
}

async function requestSpiralChatFromOpenAi(config: Config, input: SpiralChatInput): Promise<string | null> {
  if (!config.OPENAI_API_KEY) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(OPENAI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: config.OPENAI_MODEL,
        temperature: 0.4,
        messages: [
          {
            role: "system",
            content:
              "You are an AI Production Spiral coach. Help the learner complete a real task while preserving process quality. Be concise, practical, and mode-aligned. Never claim facts you do not know. If details are missing, ask one clarifying question at the end."
          },
          {
            role: "user",
            content: JSON.stringify({
              lane: input.lane,
              task: input.task,
              preProductionPlan: {
                model: input.planModel,
                mode: input.planMode,
                starterPrompt: input.starterPrompt,
                expectedResult: input.expectedResult,
                ethicsChecklist: input.ethicsChecklist
              },
              instruction:
                "Use this plan as context. Respond to each user turn in a way that helps them progress through production and post-production. Keep response under 220 words."
            })
          },
          ...input.conversation.map((message) => ({
            role: message.role,
            content: message.content
          })),
          {
            role: "user",
            content: input.prompt
          }
        ]
      }),
      signal: controller.signal
    });

    if (!response.ok) throw new Error(`openai_http_${response.status}`);

    const data = (await response.json()) as OpenAiChatCompletionResponse;
    const content = extractTextContent(data.choices?.[0]?.message?.content).trim();
    if (!content) throw new Error("openai_empty_response");
    return content;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getSpiralChatReply(config: Config, input: SpiralChatInput): Promise<SpiralChatResult> {
  try {
    const openAiReply = await requestSpiralChatFromOpenAi(config, input);
    if (!openAiReply) {
      return {
        reply: buildFallbackReply(input),
        source: "local_fallback",
        llmError: "openai_disabled"
      };
    }
    return { reply: openAiReply, source: "openai", llmError: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "openai_request_failed";
    return {
      reply: buildFallbackReply(input),
      source: "local_fallback",
      llmError: message
    };
  }
}
