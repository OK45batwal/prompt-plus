import { EnhanceLevel, sanitizeUserInput, detectImplicitTone, cleanMasterPromptOutput } from "./meta-prompt";

export const NANO_UNAVAILABLE_MESSAGE =
  "On-device Gemini Nano is unavailable in this browser. Enable Chrome Built-in AI or connect a Cloud API key in Settings.";

export interface LanguageModelSession {
  prompt(input: string): Promise<string>;
  destroy(): void;
}

export interface LanguageModelInitialPrompt {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LanguageModelCreateOptions {
  initialPrompts?: LanguageModelInitialPrompt[];
  systemPrompt?: string;
  temperature?: number;
  topK?: number;
}

export interface LanguageModelAPI {
  availability?(): Promise<"available" | "unavailable" | "downloading" | string>;
  capabilities?(): Promise<{ available: "readily" | "after-download" | "no" | string }>;
  create(opts?: LanguageModelCreateOptions): Promise<LanguageModelSession>;
}

export interface ResolvedLanguageModel {
  api: LanguageModelAPI;
  variant: "standard" | "legacy";
}

export interface DeviceEnhanceOptions {
  text: string;
  category?: string;
  tone?: string;
  length?: string;
  tokenSaver?: boolean;
  level?: EnhanceLevel;
}

export interface DeviceEnhanceResult {
  enhancedText: string;
  source: "nano";
  engineName: string;
  latencyMs: number;
  fallback: false;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Resolve the browser's Chrome Built-in AI (Gemini Nano) interface.
 * Prefers the standard global `LanguageModel` API and falls back to legacy `window.ai.languageModel`.
 */
export function getLanguageModel(): ResolvedLanguageModel | null {
  if (typeof window === "undefined") return null;
  const w = window as any;
  if (w.LanguageModel) return { api: w.LanguageModel, variant: "standard" };
  if (w.ai?.languageModel) return { api: w.ai.languageModel, variant: "legacy" };
  return null;
}

export async function checkDeviceAvailability(): Promise<"available" | "unavailable" | "downloading"> {
  const resolved = getLanguageModel();
  if (!resolved) return "unavailable";
  const { api } = resolved;
  try {
    let res: string | undefined;
    if (typeof api.availability === "function") {
      res = await api.availability();
    } else if (typeof api.capabilities === "function") {
      const caps = await api.capabilities();
      res = caps?.available;
    }
    if (res === "available" || res === "readily") return "available";
    if (res === "downloading" || res === "after-download") return "downloading";
    return "unavailable";
  } catch {
    return "unavailable";
  }
}

/**
 * Optimized prompt blueprint engineered specifically for Google Gemini Nano on-device AI.
 * Requests cohesive, natural prose without markdown heading templates or XML/bracket tags.
 */
export function buildNanoGeminiPrompt(options: DeviceEnhanceOptions): { systemPrompt: string; userPrompt: string } {
  const sanitized = sanitizeUserInput(options.text);
  const detectedTone = options.tone || detectImplicitTone(sanitized);
  const targetCategory = options.category || "General Task";
  const targetLength = options.length || "Production-Ready & Concrete";
  const level = options.level || "deep";

  const systemPrompt = `You are Gemini Nano Prompt Architect, an on-device AI prompt optimization engine.
Transform raw, incomplete, or informal user requests into a single clean, cohesive, production-ready prompt written in natural prose.

Rules:
- Write fluent, natural paragraphs tailored to the user's request. Do not use markdown heading templates (never use ### headings), robotic checklists, unrequested bullet lists, XML tags, or bracketed priority labels like [CRITICAL] or [HIGH].
- Open immediately by defining the expert role and core objective in clear sentences.
- Weave execution guidance, quality standards, and boundaries (tone: ${detectedTone}, no placeholders, no filler) naturally into the prose.
- Preserve every explicit entity, constraint, variable, and technical detail from the raw prompt. Do not invent unrequested requirements.
- Output only the finalized prompt with no greetings, preamble, sign-offs, or wrapping code fences.`;

  const userPrompt = `Task context:
Category: ${targetCategory}
Tone: ${detectedTone}
Length: ${targetLength}
Depth: ${level.toUpperCase()}${options.tokenSaver ? "\nToken economy: Keep wording concise and high-density (~40% fewer tokens, lossless)." : ""}

Raw prompt to optimize:
"""
${sanitized}
"""

Write the finalized prompt in cohesive natural prose now:`;

  return { systemPrompt, userPrompt };
}

async function createNanoSession(
  resolved: ResolvedLanguageModel,
  systemPrompt: string
): Promise<{ session: LanguageModelSession; systemPromptSetInCreate: boolean }> {
  const { api, variant } = resolved;
  const attempts: Array<{ opts: LanguageModelCreateOptions; setsSystem: boolean }> =
    variant === "standard"
      ? [
          {
            opts: {
              initialPrompts: [{ role: "system", content: systemPrompt }],
              temperature: 0.1,
              topK: 1,
            },
            setsSystem: true,
          },
          {
            opts: { systemPrompt, temperature: 0.1, topK: 1 },
            setsSystem: true,
          },
          {
            opts: { temperature: 0.1, topK: 1 },
            setsSystem: false,
          },
        ]
      : [
          {
            opts: { systemPrompt, temperature: 0.1, topK: 1 },
            setsSystem: true,
          },
          {
            opts: {
              initialPrompts: [{ role: "system", content: systemPrompt }],
              temperature: 0.1,
              topK: 1,
            },
            setsSystem: true,
          },
          {
            opts: { temperature: 0.1, topK: 1 },
            setsSystem: false,
          },
        ];

  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      const session = await api.create(attempt.opts);
      if (session) {
        return { session, systemPromptSetInCreate: attempt.setsSystem };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Failed to create on-device Gemini Nano session.");
}

/**
 * Execute enhancement directly using Chrome Gemini Nano on-device AI.
 * Throws a clear error when Gemini Nano is unavailable or generation fails.
 */
export async function enhanceWithDevice(options: DeviceEnhanceOptions): Promise<string> {
  const resolved = getLanguageModel();
  if (!resolved) {
    throw new Error(NANO_UNAVAILABLE_MESSAGE);
  }

  const availability = await checkDeviceAvailability();
  if (availability === "downloading") {
    throw new Error(
      "On-device Gemini Nano is currently downloading. Wait for the download to finish or connect a Cloud API key in Settings."
    );
  }
  if (availability !== "available") {
    throw new Error(NANO_UNAVAILABLE_MESSAGE);
  }

  const { systemPrompt, userPrompt } = buildNanoGeminiPrompt(options);
  const { session, systemPromptSetInCreate } = await createNanoSession(resolved, systemPrompt);

  try {
    const input = systemPromptSetInCreate ? userPrompt : `${systemPrompt}\n\n${userPrompt}`;
    const rawResult = await session.prompt(input);
    const cleaned = cleanMasterPromptOutput(rawResult).trim();
    if (!cleaned) {
      throw new Error(
        "On-device Gemini Nano returned an empty response. Try again or connect a Cloud API key in Settings."
      );
    }
    return cleaned;
  } finally {
    session.destroy();
  }
}

/**
 * Compatibility wrapper around `enhanceWithDevice` that returns a typed metadata result.
 * Never falls back to a local deterministic engine.
 */
export async function enhanceWithDeviceOrFallback(
  options: DeviceEnhanceOptions
): Promise<DeviceEnhanceResult> {
  const startTime = Date.now();
  const enhancedText = await enhanceWithDevice(options);

  return {
    enhancedText,
    source: "nano",
    engineName: "Gemini Nano (On-Device)",
    latencyMs: Math.max(1, Date.now() - startTime),
    fallback: false,
  };
}
