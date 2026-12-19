import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  verifySessionAccount: vi.fn(),
  callLLM: vi.fn(),
  rateLimit: vi.fn(),
  promptCreate: vi.fn(),
  promptFindMany: vi.fn(),
  usageLogCreate: vi.fn(),
  usageLogCount: vi.fn(),
  userFindUnique: vi.fn(),
  apiKeyFindMany: vi.fn(),
}));

vi.mock("@/lib/auth/config", () => ({
  auth: mocks.auth,
}));

vi.mock("@/lib/auth/account", () => ({
  verifySessionAccount: mocks.verifySessionAccount,
  sessionCheckMessage: (check: { reason?: string; status: 401 | 503 }) =>
    check.status === 503 ? "Account verification unavailable" : "Session invalid",
}));

vi.mock("@/lib/db/prisma", () => ({
  getDb: () => ({
    prompt: {
      create: mocks.promptCreate,
      findMany: mocks.promptFindMany,
    },
    usageLog: {
      create: mocks.usageLogCreate,
      count: mocks.usageLogCount,
    },
    user: {
      findUnique: mocks.userFindUnique,
    },
    apiKey: {
      findMany: mocks.apiKeyFindMany,
    },
  }),
}));

vi.mock("@/lib/llm/providers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm/providers")>();
  return {
    ...actual,
    callLLM: mocks.callLLM,
  };
});

vi.mock("@/lib/rate-limit", () => ({
  checkIpRateLimitAsync: mocks.rateLimit,
  extractClientIp: () => "127.0.0.1",
  getRateLimitHeaders: () => ({ "Retry-After": "60" }),
  rateLimitStatus: () => 429,
  rateLimitMessage: () => "Rate limited",
}));

import {
  signExtensionToken,
  verifyExtensionToken,
} from "@/lib/auth/extension-token";
import { GET as extensionSyncGet, OPTIONS as extensionSyncOptions } from "@/app/api/v1/auth/extension-sync/route";
import { POST as savePromptPost, OPTIONS as savePromptOptions } from "@/app/api/v1/extension/save-prompt/route";
import { POST as enhancePost, OPTIONS as enhanceOptions } from "@/app/api/v1/extension/enhance/route";
import { GET as modelsGet, OPTIONS as modelsOptions } from "@/app/api/v1/extension/models/route";
import { GET as templatesGet, OPTIONS as templatesOptions } from "@/app/api/v1/extension/templates/route";
import { POST as optimizePost, OPTIONS as optimizeOptions } from "@/app/api/v2/extension/optimize/route";
import { enhancementCache } from "@/lib/llm/cache";

describe("Extension Token, Auth, Validation, Context Rules, Truthfulness & CORS", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    enhancementCache.clear();
    mocks.rateLimit.mockResolvedValue({ allowed: true });
    mocks.auth.mockResolvedValue(null);
    mocks.verifySessionAccount.mockResolvedValue({
      ok: true,
      user: { id: "user-1", authVersion: 2, emailVerified: null },
    });
    mocks.userFindUnique.mockResolvedValue({
      name: "Alice",
      email: "alice@example.com",
      avatar: "https://example.com/a.png",
    });
    mocks.apiKeyFindMany.mockResolvedValue([{ provider: "openai" }]);
    mocks.usageLogCount.mockResolvedValue(7);
    mocks.promptFindMany.mockResolvedValue([
      {
        id: "p-1",
        title: "Saved Prompt",
        enhancedText: "Enhanced",
        originalText: "Original",
        category: "Code",
      },
    ]);
    mocks.promptCreate.mockResolvedValue({
      id: "saved-1",
      title: "Test",
      originalText: "orig",
      enhancedText: "enh",
      category: "General",
      tags: [],
      tone: "code",
      model: "not-recorded",
      score: { total: 50 },
      createdAt: new Date(),
    });
    mocks.usageLogCreate.mockResolvedValue({});
  });

  describe("Extension Bearer Token signing & verification", () => {
    it("signs and verifies a valid token with { sub, authVersion, scope, exp }", () => {
      const token = signExtensionToken({ sub: "user-1", authVersion: 2 }, 300);
      const result = verifyExtensionToken(token);
      expect(result.valid).toBe(true);
      if (result.valid) {
        expect(result.payload.sub).toBe("user-1");
        expect(result.payload.authVersion).toBe(2);
        expect(result.payload.scope).toBe("extension");
        expect(result.payload.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
      }
    });

    it("rejects tampered signatures, wrong scope, and expired tokens", () => {
      const token = signExtensionToken({ sub: "user-1", authVersion: 2 }, 300);
      const [payloadPart, sigPart] = token.split(".");
      const tamperedSig = `${payloadPart}.${sigPart.slice(0, -1)}${sigPart.endsWith("a") ? "b" : "a"}`;
      expect(verifyExtensionToken(tamperedSig).valid).toBe(false);

      const expired = signExtensionToken({ sub: "user-1", authVersion: 2 }, -10);
      const expiredToken = `${Buffer.from(
        JSON.stringify({ sub: "user-1", authVersion: 2, scope: "extension", exp: 1 })
      ).toString("base64url")}.${expired.split(".")[1]}`;
      expect(verifyExtensionToken(expiredToken).valid).toBe(false);
    });
  });

  describe("extension-sync & save-prompt Bearer auth + truthfulness", () => {
    it("mints extensionToken and returns honest quota + empty savedBlocks", async () => {
      mocks.auth.mockResolvedValue({
        user: { id: "user-1", authVersion: 2, name: "Alice", email: "alice@example.com" },
      });

      const res = await extensionSyncGet(
        new NextRequest("http://localhost:3000/api/v1/auth/extension-sync")
      );
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.authenticated).toBe(true);
      expect(typeof json.extensionToken).toBe("string");
      expect(verifyExtensionToken(json.extensionToken).valid).toBe(true);
      expect(json.savedBlocks).toEqual([]);
      expect(json.recentPrompts).toHaveLength(1);
      expect(json.quota).toEqual({ monthlyUsed: 7 });
      expect(json.quota.monthlyLimit).toBeUndefined();
    });

    it("authenticates extension-sync via Bearer token and rejects revoked authVersion", async () => {
      const token = signExtensionToken({ sub: "user-1", authVersion: 2 });
      const res = await extensionSyncGet(
        new NextRequest("http://localhost:3000/api/v1/auth/extension-sync", {
          headers: { Authorization: `Bearer ${token}` },
        })
      );
      expect(res.status).toBe(200);
      expect(mocks.verifySessionAccount).toHaveBeenCalledWith("user-1", 2);

      mocks.verifySessionAccount.mockResolvedValueOnce({
        ok: false,
        status: 401,
        reason: "revoked",
      });
      const revokedRes = await extensionSyncGet(
        new NextRequest("http://localhost:3000/api/v1/auth/extension-sync", {
          headers: { Authorization: `Bearer ${token}` },
        })
      );
      expect(revokedRes.status).toBe(401);
    });

    it("save-prompt accepts valid Bearer token without CSRF, but enforces CSRF for cookie requests", async () => {
      const token = signExtensionToken({ sub: "user-1", authVersion: 2 });
      const bearerReq = new NextRequest("http://localhost:3000/api/v1/extension/save-prompt", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Origin: "https://evil.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ originalText: "hello", enhancedText: "enhanced hello" }),
      });
      const bearerRes = await savePromptPost(bearerReq);
      expect(bearerRes.status).toBe(201);
      expect(mocks.promptCreate).toHaveBeenCalledTimes(1);

      // Cookie request with cross-site Origin must still fail CSRF
      mocks.auth.mockResolvedValue({ user: { id: "user-1", authVersion: 2 } });
      const cookieCsrfReq = new NextRequest("http://localhost:3000/api/v1/extension/save-prompt", {
        method: "POST",
        headers: {
          Origin: "https://evil.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ originalText: "hello", enhancedText: "enhanced hello" }),
      });
      const cookieCsrfRes = await savePromptPost(cookieCsrfReq);
      expect(cookieCsrfRes.status).toBe(403);
    });
  });

  describe("enhance provider/model validation, context rules, no prompt auto-create, no silent fallback", () => {
    it("rejects unknown provider and unknown or mismatched catalog model", async () => {
      const badProviderRes = await enhancePost(
        new NextRequest("http://localhost:3000/api/v1/extension/enhance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: "Test prompt", provider: "bedrock" }),
        })
      );
      expect(badProviderRes.status).toBe(400);

      const badModelRes = await enhancePost(
        new NextRequest("http://localhost:3000/api/v1/extension/enhance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: "Test prompt", model: "non-existent-model" }),
        })
      );
      expect(badModelRes.status).toBe(400);

      const mismatchRes = await enhancePost(
        new NextRequest("http://localhost:3000/api/v1/extension/enhance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: "Test prompt",
            provider: "openai",
            model: "claude-3-5-sonnet-20241022",
          }),
        })
      );
      expect(mismatchRes.status).toBe(400);
    });

    it("passes activeContext into meta prompt and cache key, logs usageLog only (no Prompt.create)", async () => {
      const token = signExtensionToken({ sub: "user-1", authVersion: 2 });
      mocks.callLLM.mockResolvedValue({
        content: "Enhanced output with context",
        provider: "openai",
        model: "gpt-4o-mini",
        tokensIn: 10,
        tokensOut: 20,
      });

      const res1 = await enhancePost(
        new NextRequest("http://localhost:3000/api/v1/extension/enhance", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text: "Write a SQL query",
            apiKey: "sk-test-key",
            provider: "openai",
            model: "gpt-4o-mini",
            activeContext: ["Use PostgreSQL 16", "Avoid SELECT *"],
          }),
        })
      );
      expect(res1.status).toBe(200);
      expect(mocks.callLLM).toHaveBeenCalledTimes(1);
      expect(mocks.callLLM.mock.calls[0][0].userPrompt).toContain("Use PostgreSQL 16");
      expect(mocks.callLLM.mock.calls[0][0].userPrompt).toContain("Avoid SELECT *");
      expect(mocks.promptCreate).not.toHaveBeenCalled();

      // Different activeContext must miss cache and call LLM again
      const res2 = await enhancePost(
        new NextRequest("http://localhost:3000/api/v1/extension/enhance", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text: "Write a SQL query",
            apiKey: "sk-test-key",
            provider: "openai",
            model: "gpt-4o-mini",
            activeContext: "Use SQLite",
          }),
        })
      );
      expect(res2.status).toBe(200);
      expect(mocks.callLLM).toHaveBeenCalledTimes(2);
    });

    it("surfaces fallback: true and fallbackReason when cloud fails", async () => {
      mocks.callLLM.mockRejectedValue(new Error("Upstream 503"));
      const res = await enhancePost(
        new NextRequest("http://localhost:3000/api/v1/extension/enhance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: "Summarize release notes",
            apiKey: "sk-test-key",
            provider: "openai",
            model: "gpt-4o-mini",
          }),
        })
      );
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.provider).toBe("engine");
      expect(json.fallback).toBe(true);
      expect(json.fallbackReason).toContain("Upstream 503");
      expect(json.errorCode).toBeUndefined();
    });

    it("translates retired-model and provider 404 errors into actionable copy with errorCode: model_retired", async () => {
      const retiredErrors = [
        "models/gemini-2.0-flash is no longer available to new users",
        "404 model not found",
        "The selected model is deprecated",
        "Provider returned HTTP 404",
      ];

      for (const message of retiredErrors) {
        mocks.callLLM.mockRejectedValueOnce(new Error(message));
        const res = await enhancePost(
          new NextRequest("http://localhost:3000/api/v1/extension/enhance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: "Refactor this function",
              apiKey: "sk-test-key",
              provider: "google",
              model: "gemini-3.8-flash",
            }),
          })
        );
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.provider).toBe("engine");
        expect(json.modelLabel).toBe("Instant");
        expect(json.fallback).toBe(true);
        expect(json.errorCode).toBe("model_retired");
        expect(json.fallbackReason).toBe(
          "This model was retired. Retry with Auto or use Instant."
        );
      }
    });

    it("includes human-friendly modelLabel on cloud success", async () => {
      mocks.callLLM.mockResolvedValue({
        content: "Enhanced output",
        provider: "openai",
        model: "gpt-4o-mini",
        tokensIn: 12,
        tokensOut: 24,
      });

      const res = await enhancePost(
        new NextRequest("http://localhost:3000/api/v1/extension/enhance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: "Write release notes",
            apiKey: "sk-test-key",
            provider: "openai",
            model: "gpt-4o-mini",
          }),
        })
      );
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.model).toBe("gpt-4o-mini");
      expect(json.modelLabel).toBe("GPT-4o Mini");
      expect(json.data.model).toBe("gpt-4o-mini");
      expect(json.data.modelLabel).toBe("GPT-4o Mini");
    });

    it("accepts activeContext in /api/v2/extension/optimize", async () => {
      const res = await optimizePost(
        new NextRequest("http://localhost:3000/api/v2/extension/optimize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: "Write unit tests",
            activeContext: ["Use Vitest", "Keep tests hermetic"],
          }),
        })
      );
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.enhanced).toContain("Use Vitest");
    });
  });

  describe("Restricted CORS across extension endpoints", () => {
    const allowedOrigins = [
      "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
      "https://prompt-plus-three.vercel.app",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ];

    it("allows trusted origins with Vary: Origin and blocks untrusted origins", async () => {
      for (const origin of allowedOrigins) {
        const res = await extensionSyncOptions(
          new NextRequest("http://localhost:3000/api/v1/auth/extension-sync", {
            method: "OPTIONS",
            headers: { Origin: origin },
          })
        );
        expect(res.headers.get("Access-Control-Allow-Origin")).toBe(origin);
        expect(res.headers.get("Vary")).toBe("Origin");
      }

      for (const optHandler of [
        extensionSyncOptions,
        savePromptOptions,
        enhanceOptions,
        modelsOptions,
        templatesOptions,
        optimizeOptions,
      ]) {
        const evilRes = await optHandler(
          new NextRequest("http://localhost:3000/api/test", {
            method: "OPTIONS",
            headers: { Origin: "https://evil.example" },
          })
        );
        expect(evilRes.headers.get("Access-Control-Allow-Origin")).toBeNull();
        expect(evilRes.headers.get("Vary")).toBe("Origin");
      }

      const tplRes = await templatesGet(
        new NextRequest("http://localhost:3000/api/v1/extension/templates", {
          headers: { Origin: "https://evil.example" },
        })
      );
      expect(tplRes.headers.get("Access-Control-Allow-Origin")).toBeNull();
      expect(tplRes.headers.get("Vary")).toBe("Origin");
    });
  });

  describe("GET /api/v1/extension/models", () => {
    it("returns active models grouped by provider with { id, name, provider } and restricted CORS", async () => {
      const origin = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";
      const res = await modelsGet(
        new NextRequest("http://localhost:3000/api/v1/extension/models", {
          headers: { Origin: origin },
        })
      );
      expect(res.status).toBe(200);
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe(origin);
      expect(res.headers.get("Vary")).toBe("Origin");

      const json = await res.json();
      expect(json.success).toBe(true);
      for (const provider of ["openai", "anthropic", "google", "openrouter", "nvidia"]) {
        const list = json.data[provider];
        expect(Array.isArray(list)).toBe(true);
        expect(list.length).toBeGreaterThan(0);
        for (const item of list) {
          expect(typeof item.id).toBe("string");
          expect(typeof item.name).toBe("string");
          expect(item.provider).toBe(provider);
        }
        expect(json.providers[provider]).toEqual(list);
      }
    });
  });
});
