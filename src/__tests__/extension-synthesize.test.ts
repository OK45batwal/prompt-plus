import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  rate: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkIpRateLimitAsync: mocks.rate,
  extractClientIp: () => "test",
  getRateLimitHeaders: () => ({ "Retry-After": "60" }),
  rateLimitStatus: () => 429,
  rateLimitMessage: () => "Rate limited",
}));

import { POST as extensionOptimize } from "@/app/api/v2/extension/optimize/route";

type SynthesizeFn = (
  input: string,
  options?: { tone?: string; context?: string[]; level?: "quick" | "deep" | "expert" }
) => string;

function loadBrowserSynthesize(): SynthesizeFn {
  const context: { PromptPlusSynthesis?: { synthesizeLocalPrompt: SynthesizeFn } } = {};
  vm.runInNewContext(readFileSync("extension/lib/synthesize.js", "utf8"), context);
  return context.PromptPlusSynthesis!.synthesizeLocalPrompt;
}

function loadCommonJsSynthesize(): SynthesizeFn {
  const mod: { exports: { synthesizeLocalPrompt?: SynthesizeFn } } = { exports: {} };
  const fn = new Function("module", "exports", readFileSync("extension/lib/synthesize.js", "utf8"));
  fn(mod, mod.exports);
  return mod.exports.synthesizeLocalPrompt!;
}

describe("extension/lib/synthesize.js", () => {
  const synthesize = loadBrowserSynthesize();

  it("preserves both UMD browser global and CommonJS exports and handles empty input", () => {
    const cjsSynthesize = loadCommonJsSynthesize();
    expect(typeof synthesize).toBe("function");
    expect(typeof cjsSynthesize).toBe("function");
    expect(synthesize("")).toBe("");
    expect(synthesize("   \n\t  ")).toBe("");
    expect(cjsSynthesize("Write a TypeScript helper")).toBe(synthesize("Write a TypeScript helper"));
  });

  it("removes static boilerplate and produces distinct, input-aware prompts across domains", () => {
    const codingPrompt = synthesize("Build a TypeScript rate limiter middleware for Next.js API routes with unit tests.");
    const debugPrompt = synthesize("Debug a 500 TypeError crash in our React checkout component when cart is undefined.");
    const sqlPrompt = synthesize("Write a PostgreSQL query to calculate 30-day cohort retention as a table.");
    const emailPrompt = synthesize("Draft a concise follow-up email to enterprise customers about the Q4 launch.");
    const researchPrompt = synthesize("Compare Redis vs Memcached tradeoffs for session caching for executives.");

    const outputs = [codingPrompt, debugPrompt, sqlPrompt, emailPrompt, researchPrompt];

    // No identical boilerplate
    for (const out of outputs) {
      expect(out).not.toContain("Preserve the task's intent, constraints, and requested output format.");
      expect(out).not.toContain("Do not invent facts, requirements, or results.");
    }

    // All 5 domains produce distinct role framing and guidance
    expect(new Set(outputs).size).toBe(5);

    // Coding cues
    expect(codingPrompt).toContain("TypeScript");
    expect(codingPrompt).toContain("Next.js");
    expect(codingPrompt).toContain("unit tests");
    expect(codingPrompt).toContain("senior software engineer");

    // Debugging cues
    expect(debugPrompt).toContain("React");
    expect(debugPrompt).toContain("HTTP 5xx error");
    expect(debugPrompt).toContain("root cause");
    expect(debugPrompt).toContain("minimal diff");

    // SQL cues
    expect(sqlPrompt).toContain("PostgreSQL");
    expect(sqlPrompt).toContain("comparison table");
    expect(sqlPrompt).toContain("analytics and database engineer");
    expect(sqlPrompt).toContain("indexes");

    // Email/writing cues
    expect(emailPrompt).toContain("customers / users");
    expect(emailPrompt).toContain("email");
    expect(emailPrompt).toContain("subject line");

    // Research cues
    expect(researchPrompt).toContain("Redis");
    expect(researchPrompt).toContain("executives / leadership");
    expect(researchPrompt).toContain("evaluation criteria");
  });

  it("reflects tone, level, explicit constraints, and active context rules", () => {
    const input = "Write a Python script to parse CSV logs. Do not use pandas. Keep it under 50 lines.";

    const execExpert = synthesize(input, {
      tone: "exec",
      level: "expert",
      context: ["Target Python 3.12+", "Use standard library only"],
    });
    const codeQuick = synthesize(input, {
      tone: "code",
      level: "quick",
    });

    expect(execExpert).toContain("Explicit Constraints:");
    expect(execExpert).toContain("Do not use pandas.");
    expect(execExpert).toContain("Target Python 3.12+");
    expect(execExpert).toContain("Use standard library only");
    expect(execExpert).toContain("Executive-ready");
    expect(execExpert).toContain("Stress-test the output against edge cases");

    expect(codeQuick).toContain("Technical, terse, and implementation-first");
    expect(codeQuick).toContain("Keep the response tight and direct");
    expect(codeQuick).not.toContain("Active Context");
    expect(execExpert).not.toBe(codeQuick);
  });
});

describe("POST /api/v2/extension/optimize", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rate.mockResolvedValue({ allowed: true });
  });

  it("accepts optional tone and level alongside context rules", async () => {
    const req = new NextRequest("http://localhost/api/v2/extension/optimize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "Refactor our PostgreSQL user query layer to avoid N+1 queries.",
        tone: "code",
        level: "quick",
        activeContext: ["Use Prisma client", "Keep response concise"],
      }),
    });

    const res = await extensionOptimize(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.enhanced).toContain("PostgreSQL");
    expect(json.data.enhanced).toContain("Use Prisma client");
  });
});
