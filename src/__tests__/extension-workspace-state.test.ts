import { describe, expect, it, vi } from "vitest";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const WorkspaceState = require("../../extension/lib/workspace-state.js");
const backgroundSource = readFileSync("extension/background.js", "utf8");

type Listener = (request: Record<string, unknown>, sender: unknown, respond: (value: unknown) => void) => void;

function startWorker(options?: {
  localStorage?: Record<string, unknown>;
  sessionStorage?: Record<string, unknown>;
  fetchImpl?: typeof fetch;
}) {
  let listener: Listener;
  const localData: Record<string, unknown> = structuredClone(options?.localStorage || {});
  const sessionData: Record<string, unknown> = structuredClone(options?.sessionStorage || {});
  const event = () => ({ addListener: vi.fn() });

  const local = {
    get: vi.fn((keys: string | string[] | null, cb?: (res: Record<string, unknown>) => void) => {
      const result: Record<string, unknown> = {};
      if (typeof keys === "string") {
        if (keys in localData) result[keys] = structuredClone(localData[keys]);
      } else if (Array.isArray(keys)) {
        for (const k of keys) {
          if (k in localData) result[k] = structuredClone(localData[k]);
        }
      } else {
        Object.assign(result, structuredClone(localData));
      }
      if (cb) cb(result);
      return Promise.resolve(result);
    }),
    set: vi.fn((items: Record<string, unknown>, cb?: () => void) => {
      Object.assign(localData, structuredClone(items));
      if (cb) cb();
      return Promise.resolve();
    }),
  };

  const session = {
    get: vi.fn(async (key?: string) => {
      if (typeof key === "string") {
        return key in sessionData ? { [key]: structuredClone(sessionData[key]) } : {};
      }
      return structuredClone(sessionData);
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(sessionData, structuredClone(items));
    }),
  };

  const chrome = {
    storage: { local, session },
    runtime: {
      id: "ext-test-id",
      getURL: (p: string) => `chrome-extension://ext-test-id/${p}`,
      onInstalled: event(),
      onStartup: event(),
      onMessage: { addListener: (cb: Listener) => { listener = cb; } },
      sendMessage: vi.fn().mockResolvedValue(null),
    },
    tabs: { onRemoved: event(), onUpdated: event(), query: vi.fn().mockResolvedValue([]), create: vi.fn() },
    contextMenus: { onClicked: event(), create: vi.fn() },
    commands: { onCommand: event() },
    alarms: { get: vi.fn(), create: vi.fn(), onAlarm: event() },
    notifications: { create: vi.fn().mockResolvedValue("n1") },
  };

  const fetchMock = options?.fetchImpl || vi.fn().mockResolvedValue(new Response("{}", { status: 503 }));

  vm.runInNewContext(backgroundSource, {
    chrome,
    crypto: webcrypto,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    AbortController,
    AbortSignal,
    fetch: fetchMock,
    setTimeout,
    clearTimeout,
    btoa: (str: string) => Buffer.from(str, "binary").toString("base64"),
    atob: (b64: string) => Buffer.from(b64, "base64").toString("binary"),
    PromptPlusWorkspaceState: WorkspaceState,
    console,
  });

  const internalSender = { id: "ext-test-id", url: "chrome-extension://ext-test-id/popup.html" };
  const send = <T = Record<string, unknown>>(request: Record<string, unknown>, sender = internalSender) =>
    new Promise<T>((resolve) => listener(request, sender, (value) => resolve(value as T)));

  return { send, localData, sessionData, fetchMock, chrome };
}

describe("PromptPlusWorkspaceState", () => {
  it("creates a versioned empty state and bumps revisions monotonically", () => {
    const empty = WorkspaceState.createEmptyState();
    expect(empty.version).toBe(1);
    expect(empty.revision).toBe(0);
    expect(empty.model).toBe("auto");
    expect(empty.pendingRequestId).toBeNull();
    expect(typeof empty.draftId).toBe("string");

    const rev1 = WorkspaceState.bumpRevision(empty, { input: "Write a SQL query", tone: "code" });
    expect(rev1.revision).toBe(1);
    expect(rev1.draftId).toBe(empty.draftId);
    expect(rev1.input).toBe("Write a SQL query");
    expect(typeof rev1.updatedAt).toBe("number");

    const rev2 = WorkspaceState.bumpRevision(rev1, { context: ["PostgreSQL 16"] });
    expect(rev2.revision).toBe(2);
    expect(rev2.context).toEqual(["PostgreSQL 16"]);
  });

  it("rejects stale revision writes in canApplyUpdate", () => {
    const rev1 = WorkspaceState.bumpRevision(WorkspaceState.createEmptyState(), { input: "v1" });
    const rev2 = WorkspaceState.bumpRevision(rev1, { input: "v2" });

    expect(WorkspaceState.canApplyUpdate(rev2, { baseRevision: 1, input: "stale" })).toBe(false);
    expect(WorkspaceState.canApplyUpdate(rev2, { baseRevision: 2, input: "fresh" })).toBe(true);
    expect(WorkspaceState.canApplyUpdate(rev2, { revision: 2, input: "same-rev" })).toBe(false);
    expect(WorkspaceState.canApplyUpdate(rev2, { revision: 3, input: "newer" })).toBe(true);
  });

  it("prevents late or cancelled results from overwriting an edited draft in canAcceptResult", () => {
    const started = WorkspaceState.bumpRevision(WorkspaceState.createEmptyState(), {
      input: "Original prompt",
      pendingRequestId: "req-1",
    });

    expect(WorkspaceState.canAcceptResult(started, 1, "req-1")).toBe(true);
    expect(WorkspaceState.canAcceptResult(started, 1, "req-other")).toBe(false);

    // User edits the draft while req-1 is in flight -> revision bumps to 2
    const edited = WorkspaceState.bumpRevision(started, { input: "Edited prompt" });
    expect(WorkspaceState.canAcceptResult(edited, 1, "req-1")).toBe(false);

    // User cancels the request -> pendingRequestId cleared to null
    const cancelled = WorkspaceState.bumpRevision(started, { pendingRequestId: null });
    expect(WorkspaceState.canAcceptResult(cancelled, 1, "req-1")).toBe(false);
  });

  it("migrates legacy drafts and preserves both on ambiguous timestamps", () => {
    const single = WorkspaceState.migrateLegacyDrafts({ input: "Popup draft", tone: "concise", mode: "api" }, null);
    expect(single.conflict).toBe(false);
    expect(single.state.input).toBe("Popup draft");
    expect(single.state.tone).toBe("concise");
    expect(single.recoverable).toHaveLength(0);

    const ambiguous = WorkspaceState.migrateLegacyDrafts(
      { input: "Popup version", tone: "code" },
      { input: "Panel version", output: "Panel result", tone: "research" }
    );
    expect(ambiguous.conflict).toBe(true);
    expect(ambiguous.recoverable).toHaveLength(2);
    expect(ambiguous.recoverable.map((r: { source: string }) => r.source)).toEqual(["popup", "panel"]);

    const ordered = WorkspaceState.migrateLegacyDrafts(
      { input: "Older popup", updatedAt: 1000 },
      { input: "Newer panel", updatedAt: 2000 }
    );
    expect(ordered.conflict).toBe(false);
    expect(ordered.state.input).toBe("Newer panel");
    expect(ordered.recoverable).toHaveLength(1);
    expect(ordered.recoverable[0].source).toBe("popup");
  });
});

describe("background worker model routing & workspace state arbitration", () => {
  it("saves and returns model alongside provider in saveApiKey, saveSettings, and getApiKeyMeta", async () => {
    const worker = startWorker();

    const saveKeyRes = await worker.send<{ success: boolean; provider: string; model: string; last4: string }>({
      action: "saveApiKey",
      apiKey: "sk-test-1234567890abcd",
      provider: "openai",
      model: "gpt-4o",
    });
    expect(saveKeyRes.success).toBe(true);
    expect(saveKeyRes.provider).toBe("openai");
    expect(saveKeyRes.model).toBe("gpt-4o");
    expect(saveKeyRes.last4).toBe("abcd");

    const settingsRes = await worker.send<{ success: boolean; provider: string; model: string }>({
      action: "saveSettings",
      model: "auto",
    });
    expect(settingsRes.success).toBe(true);
    expect(settingsRes.model).toBe("auto");

    const meta = await worker.send<{ hasKey: boolean; provider: string; model: string; last4: string; maskedKey: string }>({
      action: "getApiKeyMeta",
    });
    expect(meta).toEqual({ hasKey: true, provider: "openai", model: "auto", last4: "abcd", maskedKey: "••••abcd" });
  });

  it("omits model when auto/empty, sends raw id when chosen, and forwards modelLabel/errorCode/fallback", async () => {
    const capturedBodies: Array<Record<string, unknown>> = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).includes("/api/v1/extension/enhance")) {
        capturedBodies.push(JSON.parse(String(init?.body || "{}")));
        return new Response(
          JSON.stringify({
            enhanced: "Improved prompt",
            model: "gemini-3.8-flash",
            modelLabel: "Gemini 3.8 Flash",
            provider: "google",
            fallback: true,
            fallbackReason: "Primary model retired",
            errorCode: "model_retired",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 503 });
    }) as unknown as typeof fetch;

    const worker = startWorker({
      localStorage: { pp_settings: { provider: "google", model: "auto" } },
      fetchImpl,
    });

    const autoRes = await worker.send<{
      success: boolean;
      modelLabel?: string;
      errorCode?: string;
      fallback?: boolean;
      fallbackReason?: string;
      data: { modelLabel?: string; errorCode?: string };
    }>({
      action: "enhancePrompt",
      mode: "api",
      text: "Help me refactor this",
      model: "auto",
    });

    expect(capturedBodies[0].model).toBeUndefined();
    expect(autoRes.success).toBe(true);
    expect(autoRes.modelLabel).toBe("Gemini 3.8 Flash");
    expect(autoRes.errorCode).toBe("model_retired");
    expect(autoRes.fallback).toBe(true);
    expect(autoRes.fallbackReason).toBe("Primary model retired");
    expect(autoRes.data.modelLabel).toBe("Gemini 3.8 Flash");

    await worker.send({
      action: "enhancePrompt",
      mode: "api",
      text: "Use explicit model",
      model: "gemini-2.5-pro",
    });
    expect(capturedBodies[1].model).toBe("gemini-2.5-pro");
  });

  it("fetches catalog models when online and falls back to static defaults when offline", async () => {
    const onlineFetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes("/api/v1/extension/models")) {
        return new Response(
          JSON.stringify({
            modelsByProvider: {
              google: [{ id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", provider: "google" }],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 503 });
    }) as unknown as typeof fetch;

    const onlineWorker = startWorker({ fetchImpl: onlineFetch });
    const onlineRes = await onlineWorker.send<{ success: boolean; offline: boolean; modelsByProvider: Record<string, unknown[]> }>({
      action: "getCatalogModels",
    });
    expect(onlineRes.success).toBe(true);
    expect(onlineRes.offline).toBe(false);
    expect(onlineRes.modelsByProvider.google).toHaveLength(1);

    const offlineWorker = startWorker();
    const offlineRes = await offlineWorker.send<{ success: boolean; offline: boolean; modelsByProvider: Record<string, unknown[]> }>({
      action: "getCatalogModels",
    });
    expect(offlineRes.success).toBe(true);
    expect(offlineRes.offline).toBe(true);
    expect(offlineRes.modelsByProvider.openai.length).toBeGreaterThan(0);
    expect(offlineRes.modelsByProvider.google.length).toBeGreaterThan(0);
  });

  it("arbitrates workspace state writes, rejects stale revisions, and preserves pending enhance results", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes("/api/v1/extension/enhance")) {
        return new Response(
          JSON.stringify({ enhanced: "Cloud enhanced output", model: "gpt-4o-mini", provider: "openai" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 503 });
    }) as unknown as typeof fetch;

    const worker = startWorker({ fetchImpl });

    const initial = await worker.send<{ success: boolean; state: { revision: number } }>({
      action: "getWorkspaceState",
    });
    expect(initial.success).toBe(true);
    expect(initial.state.revision).toBe(0);

    const update1 = await worker.send<{ success: boolean; state: { revision: number; input: string } }>({
      action: "updateWorkspaceState",
      baseRevision: 0,
      patch: { input: "Draft v1", pendingRequestId: "req-42" },
    });
    expect(update1.success).toBe(true);
    expect(update1.state.revision).toBe(1);

    // Stale write at baseRevision: 0 must be rejected
    const stale = await worker.send<{ success: boolean; stale?: boolean; state: { revision: number } }>({
      action: "updateWorkspaceState",
      baseRevision: 0,
      patch: { input: "Stale overwrite" },
    });
    expect(stale.success).toBe(false);
    expect(stale.stale).toBe(true);
    expect(stale.state.revision).toBe(1);

    // Complete enhancement for req-42 at draftRevision 1 -> persisted to pp_workspace_state
    await worker.send({
      action: "enhancePrompt",
      mode: "api",
      text: "Draft v1",
      requestId: "req-42",
      draftRevision: 1,
    });

    const afterEnhance = await worker.send<{ success: boolean; state: { revision: number; result: string; resultRevision: number; pendingRequestId: string | null } }>({
      action: "getWorkspaceState",
    });
    expect(afterEnhance.state.result).toBe("Cloud enhanced output");
    expect(afterEnhance.state.resultRevision).toBe(1);
    expect(afterEnhance.state.pendingRequestId).toBeNull();

    // Handoff to panel bumps revision and records handoffSource
    const handoff = await worker.send<{ success: boolean; state: { revision: number; handoffSource: string } }>({
      action: "handoffToPanel",
      baseRevision: afterEnhance.state.revision,
      source: "popup",
      patch: { mode: "api" },
    });
    expect(handoff.success).toBe(true);
    expect(handoff.state.handoffSource).toBe("popup");
    expect(handoff.state.revision).toBe(afterEnhance.state.revision + 1);
  });
});
