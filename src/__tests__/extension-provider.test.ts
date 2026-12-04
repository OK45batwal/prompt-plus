import { describe, expect, it } from "vitest";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const cjsProvider = require("../../extension/lib/provider.js");

const source = readFileSync("extension/lib/provider.js", "utf8");
const loadBrowserGlobal = () =>
  vm.runInNewContext(`${source}\nPromptPlusProvider`, {});

describe("extension/lib/provider.js", () => {
  it("loads in both CommonJS (Node/Vitest) and browser global context", () => {
    const browserProvider = loadBrowserGlobal();
    expect(typeof cjsProvider.detectProvider).toBe("function");
    expect(typeof cjsProvider.maskKeyLast4).toBe("function");
    expect(typeof browserProvider.detectProvider).toBe("function");
    expect(typeof browserProvider.maskKeyLast4).toBe("function");
    expect(browserProvider.SUPPORTED_PROVIDERS).toEqual([
      "openai",
      "anthropic",
      "google",
      "openrouter",
      "nvidia",
    ]);
  });

  describe("detectProvider", () => {
    const { detectProvider } = cjsProvider;

    it("detects OpenAI keys (sk- excluding sk-ant- and sk-or-)", () => {
      expect(detectProvider("sk-proj-abc123")).toBe("openai");
      expect(detectProvider("sk-1234567890abcdef")).toBe("openai");
      expect(detectProvider("  sk-trimmed-key  ")).toBe("openai");
    });

    it("detects Anthropic keys (sk-ant-)", () => {
      expect(detectProvider("sk-ant-api03-xyz789")).toBe("anthropic");
    });

    it("detects OpenRouter keys (sk-or-)", () => {
      expect(detectProvider("sk-or-v1-abc123")).toBe("openrouter");
    });

    it("detects Google Gemini keys (AIza)", () => {
      expect(detectProvider("AIzaSyD-1234567890")).toBe("google");
    });

    it("detects NVIDIA NIM keys (nvapi-)", () => {
      expect(detectProvider("nvapi-1234567890abcdef")).toBe("nvidia");
    });

    it("returns null for unknown, empty, or non-string keys", () => {
      expect(detectProvider("")).toBeNull();
      expect(detectProvider("   ")).toBeNull();
      expect(detectProvider("unknown-key-123")).toBeNull();
      expect(detectProvider("gsk_groq_key")).toBeNull();
      expect(detectProvider(null)).toBeNull();
      expect(detectProvider(undefined)).toBeNull();
      expect(detectProvider(12345)).toBeNull();
    });
  });

  describe("maskKeyLast4", () => {
    const { maskKeyLast4 } = cjsProvider;

    it("returns only the last 4 characters of a valid key", () => {
      expect(maskKeyLast4("sk-proj-secret1234")).toBe("1234");
      expect(maskKeyLast4("  nvapi-xyz9876  ")).toBe("9876");
    });

    it("handles short or empty inputs safely", () => {
      expect(maskKeyLast4("abcd")).toBe("abcd");
      expect(maskKeyLast4("ab")).toBe("ab");
      expect(maskKeyLast4("")).toBe("");
      expect(maskKeyLast4("   ")).toBe("");
      expect(maskKeyLast4(null)).toBe("");
      expect(maskKeyLast4(undefined)).toBe("");
    });
  });
});
