import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as savePromptRoute } from "../app/api/v1/extension/save-prompt/route";
import { GET as extensionSyncRoute } from "../app/api/v1/auth/extension-sync/route";
import { GET as extensionTemplatesRoute } from "../app/api/v1/extension/templates/route";
import { EXTENSION_VERSION } from "../lib/version";

interface MockUserSession {
  user: {
    id: string;
    name: string;
    email: string;
  };
}

let mockSession: MockUserSession | null = null;

vi.mock("@/lib/auth/config", () => ({
  auth: vi.fn(() => Promise.resolve(mockSession)),
}));
vi.mock("@/lib/auth/account", () => ({
  verifySessionAccount: async () => ({ ok: true, user: { id: "test-user", authVersion: 0, emailVerified: null } }),
  sessionCheckMessage: () => "invalid session",
}));

vi.mock("@/lib/db/prisma", () => ({
  getDb: vi.fn(() => ({
    prompt: {
      create: vi.fn().mockResolvedValue({
        id: "prompt-sync-123",
        title: "Test Extension Prompt",
        originalText: "Build auth middleware",
        enhancedText: "### ROLE & PERSONA\nSenior Engineer...",
        category: "Development",
        tone: "code",
        model: "promptplus-v2",
        score: { total: 60, measuredBy: "structural", measuredTotal: null },
        createdAt: new Date(),
      }),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: "user-123",
        name: "Test User",
        email: "test@example.com",
        avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=test",
      }),
    },
    apiKey: {
      findMany: vi.fn().mockResolvedValue([{ provider: "openai", isActive: true }]),
    },
    usageLog: {
      create: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(12),
    },
  })),
}));

describe("Extension Web Sync & Save Endpoints (v2.1.3.2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSession = null;
  });

  it("POST /api/v1/extension/save-prompt should reject unauthenticated requests", async () => {
    mockSession = null;

    const req = new NextRequest("http://localhost:3000/api/v1/extension/save-prompt", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ originalText: "hello", enhancedText: "hello world" }),
    });

    const res = await savePromptRoute(req);
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.success).toBe(false);
  });

  it("POST /api/v1/extension/save-prompt should save compiled prompt for authenticated session", async () => {
    mockSession = {
      user: { id: "user-123", name: "Test User", email: "test@example.com" },
    };

    const req = new NextRequest("http://localhost:3000/api/v1/extension/save-prompt", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        originalText: "Build auth middleware",
        enhancedText: "### ROLE & PERSONA\nSenior Engineer...",
        category: "Development",
        tone: "code",
        score: 96,
      }),
    });

    const res = await savePromptRoute(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.id).toBe("prompt-sync-123");
    expect(json.data.score.measuredBy).toBe("structural");
    expect(json.data.score.measuredTotal).toBeNull();
  });

  it("GET /api/v1/auth/extension-sync should return authenticated user state and quota", async () => {
    mockSession = {
      user: { id: "user-123", name: "Test User", email: "test@example.com" },
    };

    const req = new NextRequest("http://localhost:3000/api/v1/auth/extension-sync");
    const res = await extensionSyncRoute(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.authenticated).toBe(true);
    expect(json.user.name).toBe("Test User");
    expect(typeof json.extensionToken).toBe("string");
    expect(json.quota.monthlyUsed).toBe(12);
    expect(json.quota.monthlyLimit).toBeUndefined();
    expect(json.savedBlocks).toEqual([]);
  });

  it("GET /api/v1/extension/templates should return curated blueprints with the real extension version", async () => {
    const req = new NextRequest("http://localhost:3000/api/v1/extension/templates");
    const res = await extensionTemplatesRoute(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.version).toBe(EXTENSION_VERSION);
    expect(Array.isArray(json.data.curated)).toBe(true);
    expect(json.data.curated.length).toBeGreaterThanOrEqual(4);
    expect(json.data.curated[0]).toHaveProperty("title");
    expect(json.data.curated[0]).toHaveProperty("category");
    expect(json.data.curated[0]).toHaveProperty("text");
  });
});
