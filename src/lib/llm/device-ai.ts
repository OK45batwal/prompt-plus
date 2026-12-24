import { EnhanceLevel, sanitizeUserInput, detectImplicitTone, cleanMasterPromptOutput } from "./meta-prompt";

export const NANO_UNAVAILABLE_MESSAGE =
  "On-device AI is unavailable in this browser. Enable Chrome Built-in AI, use a WebAssembly-capable browser, or connect a Cloud API key in Settings.";

export const UNIVERSAL_MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";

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
  onProgress?: (pct: number, status: string) => void;
}

export interface DeviceEnhanceResult {
  enhancedText: string;
  source: "nano" | "webgpu";
  engineName: string;
  latencyMs: number;
  fallback: false;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
interface UniversalGeneratorHandle {
  generator: (messages: LanguageModelInitialPrompt[], opts?: Record<string, unknown>) => Promise<unknown>;
  device: "webgpu" | "wasm";
}

let universalGeneratorPromise: Promise<UniversalGeneratorHandle> | null = null;
let activeProgressCallback: DeviceEnhanceOptions["onProgress"] | undefined;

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

function detectWebGPU(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator && Boolean((navigator as any).gpu);
}

function hasUniversalRuntime(): boolean {
  return typeof window !== "undefined" && typeof WebAssembly !== "undefined";
}

async function checkNanoAvailability(): Promise<"available" | "unavailable" | "downloading"> {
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

export async function checkDeviceAvailability(): Promise<"available" | "unavailable" | "downloading"> {
  const nanoAvailability = await checkNanoAvailability();
  if (nanoAvailability === "available") return "available";
  if (nanoAvailability === "downloading") return "downloading";
  if (hasUniversalRuntime()) return "available";
  return "unavailable";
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

async function runNanoEnhance(
  resolved: ResolvedLanguageModel,
  options: DeviceEnhanceOptions
): Promise<string> {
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

function getUniversalGenerator(): Promise<UniversalGeneratorHandle> {
  if (!universalGeneratorPromise) {
    universalGeneratorPromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      if (env?.backends?.onnx?.wasm) {
        env.backends.onnx.wasm.proxy = false;
        if (!globalThis.crossOriginIsolated) {
          env.backends.onnx.wasm.numThreads = 1;
        }
      }

      const progress_callback = (info: any) => {
        const cb = activeProgressCallback;
        if (!cb) return;
        const rawPct =
          typeof info?.progress === "number"
            ? info.progress
            : typeof info?.loaded === "number" && typeof info?.total === "number" && info.total > 0
              ? (info.loaded / info.total) * 100
              : undefined;
        const pct = rawPct !== undefined ? Math.max(0, Math.min(100, Math.round(rawPct))) : 0;
        const status =
          typeof info?.status === "string"
            ? info.status
            : typeof info?.file === "string"
              ? `Loading ${info.file}`
              : "Loading on-device model...";
        cb(pct, status);
      };

      const hasWebGPU = detectWebGPU();
      let device: "webgpu" | "wasm" = hasWebGPU ? "webgpu" : "wasm";
      let generator: unknown;

      if (hasWebGPU) {
        try {
          generator = await pipeline("text-generation", UNIVERSAL_MODEL_ID, {
            device: "webgpu",
            dtype: "q4",
            progress_callback,
          });
        } catch {
          device = "wasm";
          generator = await pipeline("text-generation", UNIVERSAL_MODEL_ID, {
            device: "wasm",
            dtype: "q4",
            progress_callback,
          });
        }
      } else {
        generator = await pipeline("text-generation", UNIVERSAL_MODEL_ID, {
          device: "wasm",
          dtype: "q4",
          progress_callback,
        });
      }

      return {
        generator: generator as unknown as UniversalGeneratorHandle["generator"],
        device,
      };
    })().catch((err) => {
      universalGeneratorPromise = null;
      throw err;
    });
  }
  return universalGeneratorPromise;
}

function extractGeneratedText(output: unknown): string {
  const first = Array.isArray(output) ? output[0] : output;
  const generated = (first as any)?.generated_text;
  if (typeof generated === "string") return generated;
  if (Array.isArray(generated)) {
    for (let i = generated.length - 1; i >= 0; i--) {
      const msg = generated[i];
      if (msg && typeof msg.content === "string" && msg.role === "assistant") {
        return msg.content;
      }
    }
    const last = generated[generated.length - 1];
    if (last && typeof last.content === "string") return last.content;
  }
  return "";
}

const DEVICE_MAX_NEW_TOKENS: Record<EnhanceLevel, number> = {
  quick: 256,
  deep: 420,
  expert: 600,
};

/**
 * Pre-warm the @huggingface/transformers pipeline when Chrome Gemini Nano is not present.
 * No-op if Gemini Nano is available/downloading, universal runtime is unavailable, or already cached.
 */
export async function preloadDeviceModel(
  onProgress?: (pct: number, status: string) => void
): Promise<void> {
  if (!hasUniversalRuntime()) return;
  if (universalGeneratorPromise) return;

  const nanoAvailability = await checkNanoAvailability();
  if (nanoAvailability !== "unavailable") return;

  if (onProgress) {
    activeProgressCallback = onProgress;
  }
  try {
    await getUniversalGenerator();
    onProgress?.(100, "Ready");
  } finally {
    if (activeProgressCallback === onProgress) {
      activeProgressCallback = undefined;
    }
  }
}

async function runUniversalEnhance(
  options: DeviceEnhanceOptions
): Promise<{ enhancedText: string; engineName: string }> {
  if (options.onProgress) {
    activeProgressCallback = options.onProgress;
  }
  try {
    const { generator, device } = await getUniversalGenerator();
    options.onProgress?.(100, "Ready");
    const { systemPrompt, userPrompt } = buildNanoGeminiPrompt(options);
    const messages: LanguageModelInitialPrompt[] = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];
    const level: EnhanceLevel = options.level || "deep";
    const levelTokens = DEVICE_MAX_NEW_TOKENS[level] ?? DEVICE_MAX_NEW_TOKENS.deep;
    const maxNewTokens = options.tokenSaver ? Math.min(levelTokens, 320) : levelTokens;
    const output = await generator(messages, {
      max_new_tokens: maxNewTokens,
      do_sample: false,
      return_full_text: false,
    });
    const rawResult = extractGeneratedText(output);
    const cleaned = cleanMasterPromptOutput(rawResult).trim();
    if (!cleaned) {
      throw new Error(
        "On-device AI returned an empty response. Try again or connect a Cloud API key in Settings."
      );
    }
    return {
      enhancedText: cleaned,
      engineName: device === "webgpu" ? "On-device AI (WebGPU)" : "On-device AI (WASM)",
    };
  } finally {
    if (activeProgressCallback === options.onProgress) {
      activeProgressCallback = undefined;
    }
  }
}

/**
 * Execute enhancement directly using Chrome Gemini Nano (Tier 1) or the
 * universal WebGPU/WASM @huggingface/transformers fallback (Tier 2).
 * Never falls back to a local deterministic engine.
 */
export async function enhanceWithDeviceOrFallback(
  options: DeviceEnhanceOptions
): Promise<DeviceEnhanceResult> {
  const startTime = Date.now();
  const resolved = getLanguageModel();

  if (resolved) {
    const nanoAvailability = await checkNanoAvailability();
    if (nanoAvailability === "downloading") {
      throw new Error(
        "On-device Gemini Nano is currently downloading. Wait for the download to finish or connect a Cloud API key in Settings."
      );
    }
    if (nanoAvailability === "available") {
      const enhancedText = await runNanoEnhance(resolved, options);
      return {
        enhancedText,
        source: "nano",
        engineName: "On-device Gemini Nano",
        latencyMs: Math.max(1, Date.now() - startTime),
        fallback: false,
      };
    }
  }

  if (hasUniversalRuntime()) {
    const { enhancedText, engineName } = await runUniversalEnhance(options);
    return {
      enhancedText,
      source: "webgpu",
      engineName,
      latencyMs: Math.max(1, Date.now() - startTime),
      fallback: false,
    };
  }

  throw new Error(NANO_UNAVAILABLE_MESSAGE);
}

/**
 * Execute enhancement directly using on-device AI and return the enhanced prompt string.
 * Throws a clear error when no on-device runtime is available or generation fails.
 */
export async function enhanceWithDevice(options: DeviceEnhanceOptions): Promise<string> {
  const result = await enhanceWithDeviceOrFallback(options);
  return result.enhancedText;
}
