/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  NANO_UNAVAILABLE_MESSAGE,
  buildNanoGeminiPrompt,
  checkDeviceAvailability,
  enhanceWithDevice,
  enhanceWithDeviceOrFallback,
  getLanguageModel,
} from "@/lib/llm/device-ai";

describe("Gemini Nano on-device AI", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      globalThis.window = originalWindow;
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

  it("throws an honest unavailable error when window is undefined or lacks Gemini Nano", async () => {
    delete (globalThis as any).window;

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
    expect(result.engineName).toBe("Gemini Nano (On-Device)");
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

  it("destroys the session and propagates the error when generation fails", async () => {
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

  it("checks availability with both capabilities() and availability() signatures", async () => {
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
  });
});
