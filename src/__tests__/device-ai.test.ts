/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockPipeline = vi.fn();
const mockEnv = {
  backends: {
    onnx: {
      wasm: {
        proxy: true,
        numThreads: 4,
      },
    },
  },
};

vi.mock("@huggingface/transformers", () => ({
  pipeline: (...args: any[]) => mockPipeline(...args),
  env: mockEnv,
}));

import {
  NANO_UNAVAILABLE_MESSAGE,
  UNIVERSAL_MODEL_ID,
  buildNanoGeminiPrompt,
  checkDeviceAvailability,
  enhanceWithDevice,
  enhanceWithDeviceOrFallback,
  getLanguageModel,
} from "@/lib/llm/device-ai";

describe("On-device AI (Gemini Nano + Universal WebGPU/WASM)", () => {
  const originalWindow = globalThis.window;
  const originalWebAssembly = globalThis.WebAssembly;
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPipeline.mockReset();
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      globalThis.window = originalWindow;
    }

    if (originalWebAssembly === undefined) {
      delete (globalThis as any).WebAssembly;
    } else {
      (globalThis as any).WebAssembly = originalWebAssembly;
    }

    if (originalNavigator === undefined) {
      delete (globalThis as any).navigator;
    } else {
      Object.defineProperty(globalThis, "navigator", {
        value: originalNavigator,
        configurable: true,
        writable: true,
      });
    }
  });

  it("builds a natural-prose prompt tailored for Gemini Nano without ### headings", () => {
    const { systemPrompt, userPrompt } = buildNanoGeminiPrompt({
      text: "Write a function to compute fibonacci numbers in TypeScript",
      category: "Coding",
      tone: "Technically Rigorous",
      length: "Concise",
    });

    expect(systemPrompt).toContain("Gemini Nano Prompt Architect");
    expect(systemPrompt).toContain("natural prose");
    expect(systemPrompt).not.toContain("### Role & Persona");
    expect(systemPrompt).not.toContain("### Core Objective");
    expect(systemPrompt).not.toContain("### Execution Steps");
    expect(systemPrompt).not.toContain("### Constraints & Guardrails");
    expect(systemPrompt).toContain("Technically Rigorous");

    expect(userPrompt).toContain("Category: Coding");
    expect(userPrompt).toContain("Tone: Technically Rigorous");
    expect(userPrompt).toContain("fibonacci numbers in TypeScript");
  });

  it("resolves standard LanguageModel first and legacy window.ai.languageModel second", () => {
    delete (globalThis as any).window;
    expect(getLanguageModel()).toBeNull();

    const standardLM = { availability: vi.fn(), create: vi.fn() };
    const legacyLM = { capabilities: vi.fn(), create: vi.fn() };

    (globalThis as any).window = {
      LanguageModel: standardLM,
      ai: { languageModel: legacyLM },
    };
    expect(getLanguageModel()).toEqual({ api: standardLM, variant: "standard" });

    (globalThis as any).window = {
      ai: { languageModel: legacyLM },
    };
    expect(getLanguageModel()).toEqual({ api: legacyLM, variant: "legacy" });
  });

  it("throws an honest unavailable error when window or WebAssembly is unavailable", async () => {
    delete (globalThis as any).window;

    expect(await checkDeviceAvailability()).toBe("unavailable");
    await expect(
      enhanceWithDevice({ text: "Draft a release announcement" })
    ).rejects.toThrow(NANO_UNAVAILABLE_MESSAGE);

    await expect(
      enhanceWithDeviceOrFallback({ text: "Draft a release announcement" })
    ).rejects.toThrow(NANO_UNAVAILABLE_MESSAGE);

    (globalThis as any).window = {
      LanguageModel: {
        availability: vi.fn().mockResolvedValue("unavailable"),
        create: vi.fn(),
      },
    };
    delete (globalThis as any).WebAssembly;

    expect(await checkDeviceAvailability()).toBe("unavailable");
    await expect(
      enhanceWithDevice({ text: "Draft a release announcement" })
    ).rejects.toThrow(NANO_UNAVAILABLE_MESSAGE);
  });

  it("throws a clear error when Gemini Nano is currently downloading", async () => {
    (globalThis as any).window = {
      ai: {
        languageModel: {
          capabilities: vi.fn().mockResolvedValue({ available: "after-download" }),
          create: vi.fn(),
        },
      },
    };

    expect(await checkDeviceAvailability()).toBe("downloading");
    await expect(
      enhanceWithDevice({ text: "Summarize this architecture doc" })
    ).rejects.toThrow(/downloading/i);
  });

  it("uses standard LanguageModel API with initialPrompts and destroys the session", async () => {
    const mockPrompt = vi.fn().mockResolvedValue(
      "Here is your optimized prompt:\n\nAct as a senior TypeScript engineer and implement an efficient, strictly typed Fibonacci calculator without naive unmemoized recursion."
    );
    const mockDestroy = vi.fn();
    const mockCreate = vi.fn().mockResolvedValue({
      prompt: mockPrompt,
      destroy: mockDestroy,
    });

    (globalThis as any).window = {
      LanguageModel: {
        availability: vi.fn().mockResolvedValue("available"),
        create: mockCreate,
      },
    };

    const result = await enhanceWithDeviceOrFallback({
      text: "TypeScript fibonacci function",
    });

    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        initialPrompts: [
          expect.objectContaining({
            role: "system",
            content: expect.stringContaining("Gemini Nano Prompt Architect"),
          }),
        ],
        temperature: 0.1,
        topK: 1,
      })
    );
    expect(mockPrompt).toHaveBeenCalledWith(expect.stringContaining("TypeScript fibonacci function"));
    expect(result.source).toBe("nano");
    expect(result.fallback).toBe(false);
    expect(result.engineName).toBe("On-device Gemini Nano");
    expect(result.enhancedText).not.toContain("Here is your optimized prompt:");
    expect(result.enhancedText).toContain("senior TypeScript engineer");
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it("falls back from initialPrompts to systemPrompt on standard LanguageModel API", async () => {
    const mockPrompt = vi.fn().mockResolvedValue(
      "Act as a concise product writer and draft a launch announcement for our open source CLI release."
    );
    const mockDestroy = vi.fn();
    const mockCreate = vi
      .fn()
      .mockRejectedValueOnce(new Error("initialPrompts not supported"))
      .mockResolvedValueOnce({
        prompt: mockPrompt,
        destroy: mockDestroy,
      });

    (globalThis as any).window = {
      LanguageModel: {
        availability: vi.fn().mockResolvedValue("available"),
        create: mockCreate,
      },
    };

    const enhanced = await enhanceWithDevice({
      text: "Open source CLI launch post",
    });

    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(mockCreate.mock.calls[0][0]).toHaveProperty("initialPrompts");
    expect(mockCreate.mock.calls[1][0]).toHaveProperty("systemPrompt");
    expect(enhanced).toContain("launch announcement");
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it("supports legacy window.ai.languageModel API with systemPrompt and cleans up session", async () => {
    const mockPrompt = vi.fn().mockResolvedValue(
      "Act as a lead systems engineer and design a resilient distributed retry queue with exponential backoff."
    );
    const mockDestroy = vi.fn();
    const mockCreate = vi.fn().mockResolvedValue({
      prompt: mockPrompt,
      destroy: mockDestroy,
    });

    (globalThis as any).window = {
      ai: {
        languageModel: {
          capabilities: vi.fn().mockResolvedValue({ available: "readily" }),
          create: mockCreate,
        },
      },
    };

    const enhanced = await enhanceWithDevice({
      text: "Distributed retry queue design",
    });

    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        systemPrompt: expect.stringContaining("Gemini Nano Prompt Architect"),
        temperature: 0.1,
        topK: 1,
      })
    );
    expect(enhanced).toContain("distributed retry queue");
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it("prepends systemPrompt to prompt() input when create() rejects both system options", async () => {
    const mockPrompt = vi.fn().mockResolvedValue(
      "Act as a security reviewer and audit the authentication middleware for session fixation risks."
    );
    const mockDestroy = vi.fn();
    const mockCreate = vi
      .fn()
      .mockRejectedValueOnce(new Error("initialPrompts unsupported"))
      .mockRejectedValueOnce(new Error("systemPrompt unsupported"))
      .mockResolvedValueOnce({
        prompt: mockPrompt,
        destroy: mockDestroy,
      });

    (globalThis as any).window = {
      LanguageModel: {
        availability: vi.fn().mockResolvedValue("available"),
        create: mockCreate,
      },
    };

    const enhanced = await enhanceWithDevice({
      text: "Audit auth middleware",
    });

    expect(mockCreate).toHaveBeenCalledTimes(3);
    expect(mockPrompt.mock.calls[0][0]).toContain("Gemini Nano Prompt Architect");
    expect(mockPrompt.mock.calls[0][0]).toContain("Audit auth middleware");
    expect(enhanced).toContain("security reviewer");
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it("destroys the session and propagates the error when Tier 1 generation fails", async () => {
    const mockPrompt = vi.fn().mockRejectedValue(new Error("GPU context lost / OOM"));
    const mockDestroy = vi.fn();
    const mockCreate = vi.fn().mockResolvedValue({
      prompt: mockPrompt,
      destroy: mockDestroy,
    });

    (globalThis as any).window = {
      LanguageModel: {
        availability: vi.fn().mockResolvedValue("available"),
        create: mockCreate,
      },
    };

    await expect(
      enhanceWithDeviceOrFallback({ text: "Create a design system token structure" })
    ).rejects.toThrow("GPU context lost / OOM");

    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it("checks availability with Nano capabilities(), availability(), and universal WebAssembly fallback", async () => {
    (globalThis as any).window = {
      ai: {
        languageModel: {
          capabilities: vi.fn().mockResolvedValue({ available: "after-download" }),
        },
      },
    };

    expect(await checkDeviceAvailability()).toBe("downloading");

    (globalThis as any).window = {
      LanguageModel: {
        availability: vi.fn().mockResolvedValue("readily"),
      },
    };

    expect(await checkDeviceAvailability()).toBe("available");

    (globalThis as any).window = {};
    expect(await checkDeviceAvailability()).toBe("available");
  });

  it("falls back to @huggingface/transformers with WebGPU when Nano is unavailable and caches singleton", async () => {
    vi.resetModules();
    const mod = await import("@/lib/llm/device-ai");

    (globalThis as any).window = {};
    Object.defineProperty(globalThis, "navigator", {
      value: { gpu: {} },
      configurable: true,
      writable: true,
    });

    const mockGenerator = vi.fn().mockResolvedValue([
      {
        generated_text: [
          { role: "system", content: "sys" },
          { role: "user", content: "usr" },
          {
            role: "assistant",
            content:
              "Here is your optimized prompt:\n\nAct as a principal frontend engineer and build an accessible keyboard-navigable command palette.",
          },
        ],
      },
    ]);

    mockPipeline.mockImplementation(async (_task: string, _model: string, opts: any) => {
      opts.progress_callback?.({ status: "downloading", progress: 42 });
      opts.progress_callback?.({ status: "ready", progress: 100 });
      return mockGenerator;
    });

    const progressUpdates: Array<[number, string]> = [];
    const result1 = await mod.enhanceWithDeviceOrFallback({
      text: "build a command palette",
      onProgress: (pct, status) => progressUpdates.push([pct, status]),
    });

    expect(mockPipeline).toHaveBeenCalledTimes(1);
    expect(mockPipeline).toHaveBeenCalledWith(
      "text-generation",
      UNIVERSAL_MODEL_ID,
      expect.objectContaining({
        device: "webgpu",
        dtype: "q4",
        progress_callback: expect.any(Function),
      })
    );
    expect(progressUpdates).toContainEqual([42, "downloading"]);
    expect(progressUpdates).toContainEqual([100, "Ready"]);
    expect(result1.source).toBe("webgpu");
    expect(result1.engineName).toBe("On-device AI (WebGPU)");
    expect(result1.fallback).toBe(false);
    expect(result1.enhancedText).not.toContain("Here is your optimized prompt:");
    expect(result1.enhancedText).toContain("command palette");

    // Second call reuses the cached singleton pipeline
    const result2 = await mod.enhanceWithDeviceOrFallback({
      text: "build a toast notification system",
    });
    expect(mockPipeline).toHaveBeenCalledTimes(1);
    expect(mockGenerator).toHaveBeenCalledTimes(2);
    expect(result2.source).toBe("webgpu");
  });

  it("uses WASM device when navigator.gpu is absent and handles string generated_text", async () => {
    vi.resetModules();
    const mod = await import("@/lib/llm/device-ai");

    (globalThis as any).window = {};
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
      writable: true,
    });

    const mockGenerator = vi.fn().mockResolvedValue([
      {
        generated_text:
          "Act as a technical editor and tighten this architecture proposal for executive clarity.",
      },
    ]);
    mockPipeline.mockResolvedValue(mockGenerator);

    const result = await mod.enhanceWithDeviceOrFallback({
      text: "Tighten architecture proposal",
      tokenSaver: true,
    });

    expect(mockPipeline).toHaveBeenCalledWith(
      "text-generation",
      UNIVERSAL_MODEL_ID,
      expect.objectContaining({
        device: "wasm",
        dtype: "q4",
      })
    );
    expect(result.source).toBe("webgpu");
    expect(result.engineName).toBe("On-device AI (WASM)");
    expect(result.enhancedText).toContain("architecture proposal");
    expect(mockGenerator).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ role: "system" }),
        expect.objectContaining({ role: "user" }),
      ]),
      expect.objectContaining({
        max_new_tokens: 320,
        do_sample: false,
        return_full_text: false,
      })
    );
  });

  it("resets cached singleton promise if Tier 2 model loading fails", async () => {
    vi.resetModules();
    const mod = await import("@/lib/llm/device-ai");

    (globalThis as any).window = {};
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
      writable: true,
    });

    mockPipeline.mockRejectedValueOnce(new Error("Model download failed"));

    await expect(
      mod.enhanceWithDevice({ text: "Summarize API changelog" })
    ).rejects.toThrow("Model download failed");

    const mockGenerator = vi.fn().mockResolvedValue([
      {
        generated_text:
          "Act as a developer advocate and summarize the API changelog clearly.",
      },
    ]);
    mockPipeline.mockResolvedValueOnce(mockGenerator);

    const enhanced = await mod.enhanceWithDevice({ text: "Summarize API changelog" });
    expect(mockPipeline).toHaveBeenCalledTimes(2);
    expect(enhanced).toContain("developer advocate");
  });

  it("preloadDeviceModel is a no-op when Nano is available or universal runtime is absent", async () => {
    vi.resetModules();
    const mod = await import("@/lib/llm/device-ai");

    // No window -> no-op
    delete (globalThis as any).window;
    await mod.preloadDeviceModel();
    expect(mockPipeline).not.toHaveBeenCalled();

    // Nano available -> no-op
    (globalThis as any).window = {
      LanguageModel: {
        availability: vi.fn().mockResolvedValue("available"),
        create: vi.fn(),
      },
    };
    await mod.preloadDeviceModel();
    expect(mockPipeline).not.toHaveBeenCalled();
  });

  it("preloadDeviceModel pre-warms pipeline once when Nano is unavailable and reuses cached singleton", async () => {
    vi.resetModules();
    const mod = await import("@/lib/llm/device-ai");

    (globalThis as any).window = {};
    Object.defineProperty(globalThis, "navigator", {
      value: { gpu: {} },
      configurable: true,
      writable: true,
    });

    const mockGenerator = vi.fn().mockResolvedValue([
      {
        generated_text:
          "Act as a senior backend engineer and design an idempotent webhook processor.",
      },
    ]);
    mockPipeline.mockImplementation(async (_task: string, _model: string, opts: any) => {
      opts.progress_callback?.({ status: "downloading", progress: 55 });
      return mockGenerator;
    });

    const progressUpdates: Array<[number, string]> = [];
    await mod.preloadDeviceModel((pct, status) => progressUpdates.push([pct, status]));

    expect(mockPipeline).toHaveBeenCalledTimes(1);
    expect(progressUpdates).toContainEqual([55, "downloading"]);
    expect(progressUpdates).toContainEqual([100, "Ready"]);

    // Second preload call is a no-op because pipeline is already cached
    await mod.preloadDeviceModel();
    expect(mockPipeline).toHaveBeenCalledTimes(1);

    // Subsequent enhance reuses the preloaded pipeline
    const result = await mod.enhanceWithDeviceOrFallback({
      text: "Design an idempotent webhook processor",
    });
    expect(mockPipeline).toHaveBeenCalledTimes(1);
    expect(result.source).toBe("webgpu");
  });

  it("falls back from webgpu to wasm when webgpu pipeline throws a blob/backend error", async () => {
    vi.resetModules();
    const mod = await import("@/lib/llm/device-ai");

    mockEnv.backends.onnx.wasm.proxy = true;
    mockEnv.backends.onnx.wasm.numThreads = 4;

    (globalThis as any).window = {};
    Object.defineProperty(globalThis, "navigator", {
      value: { gpu: {} },
      configurable: true,
      writable: true,
    });

    const mockGenerator = vi.fn().mockResolvedValue([
      {
        generated_text:
          "Act as a senior reliability engineer and write a runbook for handling database failovers.",
      },
    ]);

    mockPipeline
      .mockRejectedValueOnce(
        new Error(
          "no available backend found. ERR: [webgpu] TypeError: Failed to fetch dynamically imported module: blob:https://prompt-plus-three.vercel.app/1234"
        )
      )
      .mockResolvedValueOnce(mockGenerator);

    const result = await mod.enhanceWithDeviceOrFallback({
      text: "Write a database failover runbook",
    });

    expect(mockEnv.backends.onnx.wasm.proxy).toBe(false);
    if (!globalThis.crossOriginIsolated) {
      expect(mockEnv.backends.onnx.wasm.numThreads).toBe(1);
    }

    expect(mockPipeline).toHaveBeenCalledTimes(2);
    expect(mockPipeline).toHaveBeenNthCalledWith(
      1,
      "text-generation",
      UNIVERSAL_MODEL_ID,
      expect.objectContaining({
        device: "webgpu",
        dtype: "q4",
      })
    );
    expect(mockPipeline).toHaveBeenNthCalledWith(
      2,
      "text-generation",
      UNIVERSAL_MODEL_ID,
      expect.objectContaining({
        device: "wasm",
        dtype: "q4",
      })
    );
    expect(result.source).toBe("webgpu");
    expect(result.engineName).toBe("On-device AI (WASM)");
    expect(result.fallback).toBe(false);
    expect(result.enhancedText).toContain("database failovers");
  });

  it.each([
    ["quick", 256],
    ["deep", 420],
    ["expert", 600],
  ] as const)(
    "scales WebGPU/WASM max_new_tokens by level (%s -> %d) with greedy decoding (do_sample: false)",
    async (level, expectedTokens) => {
      vi.resetModules();
      const mod = await import("@/lib/llm/device-ai");

      (globalThis as any).window = {};
      Object.defineProperty(globalThis, "navigator", {
        value: {},
        configurable: true,
        writable: true,
      });

      const mockGenerator = vi.fn().mockResolvedValue([
        {
          generated_text: "Act as a staff engineer and draft a clear migration plan.",
        },
      ]);
      mockPipeline.mockResolvedValue(mockGenerator);

      await mod.enhanceWithDeviceOrFallback({
        text: "Draft a database migration plan",
        level,
      });

      expect(mockGenerator).toHaveBeenCalledWith(
        expect.any(Array),
        expect.objectContaining({
          max_new_tokens: expectedTokens,
          do_sample: false,
          return_full_text: false,
        })
      );
    }
  );
});
