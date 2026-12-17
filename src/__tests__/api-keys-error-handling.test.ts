import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import crypto from "node:crypto";

vi.mock("@/lib/auth/config", () => ({
  auth: vi.fn().mockResolvedValue({ user: { id: "user_test_err", email: "err@example.com", authVersion: 0 } }),
}));

vi.mock("@/lib/auth/account", () => ({
  verifySessionAccount: async () => ({
    ok: true,
    user: { id: "user_test_err", authVersion: 0, emailVerified: null },
  }),
  sessionCheckMessage: () => "invalid session",
}));

interface MockApiKeyRow {
  id: string;
  userId: string;
  provider: string;
  apiKeyEnc: string;
  keyHint: string | null;
  isActive: boolean;
  lastUsedAt: Date | null;
  usageCount: number;
  lastValidatedAt: Date | null;
  lastValidationStatus: string | null;
  createdAt: Date;
}

const mockRows: MockApiKeyRow[] = [];

vi.mock("@/lib/db/prisma", () => ({
  getDb: () => ({
    apiKey: {
      findMany: vi.fn().mockImplementation(async ({ where }) =>
        mockRows.filter((r) => r.userId === where.userId)
      ),
      findFirst: vi.fn().mockImplementation(async ({ where }) =>
        mockRows.find(
          (r) =>
            r.userId === where.userId &&
            r.provider === where.provider &&
            (where.isActive === undefined || r.isActive === where.isActive)
        ) || null
      ),
      upsert: vi.fn().mockImplementation(async ({ where, create, update }) => {
        const { userId, provider } = where.userId_provider;
        const existing = mockRows.find((r) => r.userId === userId && r.provider === provider);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row: MockApiKeyRow = {
          id: `key_${Date.now()}`,
          userId: create.userId,
          provider: create.provider,
          apiKeyEnc: create.apiKeyEnc,
          keyHint: create.keyHint ?? null,
          isActive: create.isActive ?? true,
          lastUsedAt: null,
          usageCount: 0,
          lastValidatedAt: null,
          lastValidationStatus: null,
          createdAt: new Date(),
        };
        mockRows.push(row);
        return row;
      }),
      deleteMany: vi.fn().mockImplementation(async ({ where }) => {
        let count = 0;
        for (let i = mockRows.length - 1; i >= 0; i--) {
          const r = mockRows[i];
          if (r.userId === where.userId && (!where.provider || r.provider === where.provider)) {
            mockRows.splice(i, 1);
            count++;
          }
        }
        return { count };
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  }),
}));

import { encrypt, decrypt } from "@/lib/crypto";
import { GET as getApiKeys, POST as postApiKey, DELETE as deleteApiKey } from "@/app/api/v1/api-keys/route";
import { POST as testApiKey } from "@/app/api/v1/api-keys/test/route";

describe("API Keys Error Handling & Production Crypto Fallback", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    mockRows.length = 0;
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("Crypto production key resolution", () => {
    it("falls back to AUTH_SECRET in production when ENCRYPTION_KEY is unset", () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.ENCRYPTION_KEY;
      delete process.env.NEXTAUTH_SECRET;
      process.env.AUTH_SECRET = "prod-auth-secret-at-least-32-characters-long";

      const encrypted = encrypt("sk-proj-prod-fallback-1234");
      expect(decrypt(encrypted)).toBe("sk-proj-prod-fallback-1234");
    });

    it("falls back to NEXTAUTH_SECRET in production when ENCRYPTION_KEY and AUTH_SECRET are unset", () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.ENCRYPTION_KEY;
      delete process.env.AUTH_SECRET;
      process.env.NEXTAUTH_SECRET = "prod-nextauth-secret-at-least-32-chars-long";

      const encrypted = encrypt("sk-ant-prod-fallback-5678");
      expect(decrypt(encrypted)).toBe("sk-ant-prod-fallback-5678");
    });

    it("prefers ENCRYPTION_KEY over AUTH_SECRET when both are set, while still decrypting legacy AUTH_SECRET rows", () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      const authSecret = "auth-secret-32-characters-minimum-0001";
      const encKey = "encryption-key-32-characters-min-0002";
      process.env.AUTH_SECRET = authSecret;
      process.env.ENCRYPTION_KEY = encKey;

      const ciphertext = encrypt("sk-proj-separated-9999");
      expect(decrypt(ciphertext)).toBe("sk-proj-separated-9999");

      // Encrypt with authSecret only (legacy) and verify decrypt() still handles it
      const iv = crypto.randomBytes(12);
      const legacyKey = crypto.createHash("sha256").update(authSecret).digest();
      const cipher = crypto.createCipheriv("aes-256-gcm", legacyKey, iv);
      const enc = cipher.update("sk-legacy-1234", "utf8", "hex") + cipher.final("hex");
      const legacyPayload = `${iv.toString("hex")}:${enc}:${cipher.getAuthTag().toString("hex")}`;

      expect(decrypt(legacyPayload)).toBe("sk-legacy-1234");
    });

    it("throws in production when ENCRYPTION_KEY is shorter than 32 characters", () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.ENCRYPTION_KEY = "too-short";
      process.env.AUTH_SECRET = "prod-auth-secret-at-least-32-characters-long";

      expect(() => encrypt("sk-proj-1234")).toThrow(
        "FATAL: ENCRYPTION_KEY must be at least 32 characters long."
      );
    });
  });

  describe("POST /api/v1/api-keys", () => {
    it("saves an API key in production when AUTH_SECRET is set and ENCRYPTION_KEY is unset (no 500)", async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.ENCRYPTION_KEY;
      process.env.AUTH_SECRET = "prod-auth-secret-at-least-32-characters-long";

      const req = new NextRequest("http://localhost:3000/api/v1/api-keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ provider: "openai", apiKey: "  sk-proj-validkey9876  " }),
      });

      const res = await postApiKey(req);
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.data.provider).toBe("openai");
      expect(json.data.keyHint).toBe("sk-proj-••••••••9876");
      expect(decrypt(mockRows[0].apiKeyEnc)).toBe("sk-proj-validkey9876");
    });

    it("returns 503 encryption_unconfigured instead of 500 when no encryption secret is available in production", async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.ENCRYPTION_KEY;
      delete process.env.AUTH_SECRET;
      delete process.env.NEXTAUTH_SECRET;

      const req = new NextRequest("http://localhost:3000/api/v1/api-keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ provider: "openai", apiKey: "sk-proj-validkey9876" }),
      });

      const res = await postApiKey(req);
      expect(res.status).toBe(503);
      const json = await res.json();
      expect(json.code).toBe("encryption_unconfigured");
    });

    it("rejects whitespace-only or too-short keys with 400", async () => {
      const req = new NextRequest("http://localhost:3000/api/v1/api-keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ provider: "openai", apiKey: "   ab   " }),
      });

      const res = await postApiKey(req);
      expect(res.status).toBe(400);
    });
  });

  describe("GET & DELETE /api/v1/api-keys", () => {
    it("masks keyHint safely on GET even when stored ciphertext cannot be decrypted", async () => {
      mockRows.push({
        id: "key_corrupt",
        userId: "user_test_err",
        provider: "anthropic",
        apiKeyEnc: "not-valid-ciphertext",
        keyHint: null,
        isActive: true,
        lastUsedAt: null,
        usageCount: 0,
        lastValidatedAt: null,
        lastValidationStatus: null,
        createdAt: new Date(),
      });

      const res = await getApiKeys(new NextRequest("http://localhost:3000/api/v1/api-keys"));
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data).toHaveLength(1);
      expect(json.data[0].keyHint).toBe("••••••••");
    });

    it("deletes a key when X-Requested-With header is present and rejects 403 without CSRF headers", async () => {
      mockRows.push({
        id: "key_del",
        userId: "user_test_err",
        provider: "openai",
        apiKeyEnc: encrypt("sk-proj-delete-me-1234"),
        keyHint: "sk-proj-••••••••1234",
        isActive: true,
        lastUsedAt: null,
        usageCount: 0,
        lastValidatedAt: null,
        lastValidationStatus: null,
        createdAt: new Date(),
      });

      const noCsrf = new NextRequest("http://localhost:3000/api/v1/api-keys?provider=openai", {
        method: "DELETE",
      });
      expect((await deleteApiKey(noCsrf)).status).toBe(403);
      expect(mockRows).toHaveLength(1);

      const withCsrf = new NextRequest("http://localhost:3000/api/v1/api-keys?provider=openai", {
        method: "DELETE",
        headers: { "X-Requested-With": "XMLHttpRequest" },
      });
      const res = await deleteApiKey(withCsrf);
      expect(res.status).toBe(200);
      expect(mockRows).toHaveLength(0);
    });
  });

  describe("POST /api/v1/api-keys/test", () => {
    it("returns 400 missing_key when no key is saved and none is submitted", async () => {
      const req = new NextRequest("http://localhost:3000/api/v1/api-keys/test", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
        body: JSON.stringify({ provider: "openai" }),
      });

      const res = await testApiKey(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.code).toBe("missing_key");
    });

    it("returns 400 key_decrypt_failed instead of 500 when stored key cannot be decrypted", async () => {
      mockRows.push({
        id: "key_bad",
        userId: "user_test_err",
        provider: "openai",
        apiKeyEnc: "00:00:00",
        keyHint: "sk-proj-••••••••0000",
        isActive: true,
        lastUsedAt: null,
        usageCount: 0,
        lastValidatedAt: null,
        lastValidationStatus: null,
        createdAt: new Date(),
      });

      const req = new NextRequest("http://localhost:3000/api/v1/api-keys/test", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
        body: JSON.stringify({ provider: "openai" }),
      });

      const res = await testApiKey(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.code).toBe("key_decrypt_failed");
    });
  });
});
