if (typeof importScripts === "function") {
  importScripts("lib/provider.js", "lib/workspace-state.js");
}

function getProviderUtils() {
  if (typeof PromptPlusProvider !== "undefined") return PromptPlusProvider;
  return {
    SUPPORTED_PROVIDERS: ["openai", "anthropic", "google", "openrouter", "nvidia"],
    normalizeApiKey(key) {
      if (!key || typeof key !== "string") return "";
      let cleaned = key.trim().replace(/^bearer\s+/i, "").trim();
      if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
        cleaned = cleaned.slice(1, -1).trim();
      }
      return cleaned;
    },
    detectProvider(key) {
      const trimmed = this.normalizeApiKey(key);
      if (!trimmed) return null;
      if (trimmed.startsWith("sk-ant-")) return "anthropic";
      if (trimmed.startsWith("sk-or-")) return "openrouter";
      if (trimmed.startsWith("nvapi-")) return "nvidia";
      if (trimmed.startsWith("AIza")) return "google";
      if (trimmed.startsWith("sk-")) return "openai";
      return null;
    },
    maskKeyLast4(key) {
      if (!key || typeof key !== "string") return "";
      const trimmed = key.trim();
      return trimmed.length <= 4 ? trimmed : trimmed.slice(-4);
    },
  };
}

// The bearer token, provider key, and prompt text are only ever sent to this
// HTTPS origin. Do not add a plaintext or development host here.
const API_URLS = ["https://prompt-plus-three.vercel.app"];

const STORAGE_KEY = "pp_settings";
const WORKSPACE_STATE_KEY = "pp_workspace_state";
const POPUP_LEGACY_DRAFT_KEY = "pp_popup_draft";
const PANEL_LEGACY_DRAFT_KEY = "pp_panel_draft";
const PENDING_ENHANCE_SESSION_KEY = "pp_pending_enhance_request";
const HEALTH_ALARM_NAME = "pp-health-check";
const MAX_STUDIO_PROMPT_CHARS = 1500;

const DEFAULT_CATALOG_MODELS = {
  openai: [{ id: "gpt-4o-mini", name: "GPT-4o Mini", provider: "openai" }],
  anthropic: [{ id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet", provider: "anthropic" }],
  google: [{ id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", provider: "google" }],
  openrouter: [{ id: "nvidia/nemotron-3.5-super-vl:free", name: "Nemotron 3.5 Super VL (Free)", provider: "openrouter" }],
  nvidia: [{ id: "meta/llama-3.3-70b-instruct", name: "Llama 3.3 70B Instruct", provider: "nvidia" }],
};

function getWorkspaceStateUtils() {
  if (typeof PromptPlusWorkspaceState !== "undefined") return PromptPlusWorkspaceState;
  const createEmptyState = (overrides = {}) => ({
    version: 1,
    draftId: overrides.draftId || `draft_${Date.now().toString(36)}`,
    revision: Number.isInteger(overrides.revision) && overrides.revision >= 0 ? overrides.revision : 0,
    updatedAt: typeof overrides.updatedAt === "number" ? overrides.updatedAt : null,
    input: typeof overrides.input === "string" ? overrides.input : "",
    tone: typeof overrides.tone === "string" && overrides.tone ? overrides.tone : "code",
    context: Array.isArray(overrides.context) ? overrides.context.filter((x) => typeof x === "string") : [],
    mode: ["device", "api"].includes(overrides.mode) ? overrides.mode : "device",
    provider: typeof overrides.provider === "string" && overrides.provider ? overrides.provider : null,
    model: typeof overrides.model === "string" && overrides.model.trim() ? overrides.model.trim() : "auto",
    result: typeof overrides.result === "string" ? overrides.result : "",
    resultRevision: Number.isInteger(overrides.resultRevision) ? overrides.resultRevision : null,
    resultSource: typeof overrides.resultSource === "string" ? overrides.resultSource : "",
    fallbackReason: typeof overrides.fallbackReason === "string" ? overrides.fallbackReason : "",
    pendingRequestId: typeof overrides.pendingRequestId === "string" && overrides.pendingRequestId ? overrides.pendingRequestId : null,
    handoffSource: typeof overrides.handoffSource === "string" && overrides.handoffSource ? overrides.handoffSource : null,
  });
  return {
    createEmptyState,
    normalizeState: (s) => createEmptyState(s && typeof s === "object" ? s : {}),
    bumpRevision: (state, patch = {}) => {
      const base = createEmptyState(state && typeof state === "object" ? state : {});
      return createEmptyState({
        ...base,
        ...patch,
        version: 1,
        revision: (base.revision || 0) + 1,
        updatedAt: typeof patch.updatedAt === "number" ? patch.updatedAt : Date.now(),
      });
    },
    canApplyUpdate: (current, incoming) => {
      if (!incoming || typeof incoming !== "object") return false;
      if (!current || typeof current !== "object") return true;
      const curRev = Number.isInteger(current.revision) ? current.revision : 0;
      if (Number.isInteger(incoming.baseRevision)) return incoming.baseRevision === curRev;
      if (Number.isInteger(incoming.revision)) {
        if (curRev === 0 && current.updatedAt === null) return incoming.revision >= 0;
        return incoming.revision > curRev;
      }
      return false;
    },
    canAcceptResult: (current, resultRevision, requestId) => {
      if (!current || typeof current !== "object") return false;
      if (!Number.isInteger(resultRevision) || resultRevision !== current.revision) return false;
      if (current.pendingRequestId) return requestId === current.pendingRequestId;
      if (requestId) return false;
      return true;
    },
    migrateLegacyDrafts: (popupDraft, panelDraft) => {
      const d = panelDraft || popupDraft;
      if (!d || typeof d !== "object") return { state: createEmptyState(), conflict: false, recoverable: [] };
      return {
        state: createEmptyState({
          revision: 1,
          input: d.input || "",
          result: d.result || d.output || "",
          tone: d.tone || "code",
          mode: d.mode === "api" ? "api" : "device",
          context: Array.isArray(d.context) ? d.context : [],
        }),
        conflict: false,
        recoverable: [],
      };
    },
  };
}

let workspaceStateQueue = Promise.resolve();
function queueWorkspaceState(operation) {
  const next = workspaceStateQueue.then(operation);
  workspaceStateQueue = next.catch(() => {});
  return next;
}

function localStorageGet(keys) {
  return new Promise((resolve) => {
    chrome.storage.local.get(keys, (data) => resolve(data || {}));
  });
}

function localStorageSet(items) {
  return new Promise((resolve) => {
    chrome.storage.local.set(items, () => resolve());
  });
}

async function sessionStorageGet(key) {
  if (!chrome.storage?.session?.get) return {};
  try {
    return (await chrome.storage.session.get(key)) || {};
  } catch {
    return {};
  }
}

async function sessionStorageSet(items) {
  if (!chrome.storage?.session?.set) return;
  try {
    await chrome.storage.session.set(items);
  } catch {
    // Ignore session storage errors in constrained environments
  }
}

async function getStoredExtensionToken() {
  const data = await new Promise((resolve) => {
    chrome.storage.local.get("pp_web_session", resolve);
  });
  return data?.pp_web_session?.extensionToken || "";
}

// ---------- Provider key obfuscation ----------
// The AES key lives in the same storage area as the ciphertext, so this hides the
// key from casual inspection only. It is not confidentiality against a profile reader.
async function getOrCreateInstallationKey() {
  const data = await new Promise((resolve) => chrome.storage.local.get("pp_install_key", resolve));
  if (data?.pp_install_key) {
    try {
      const raw = new Uint8Array(data.pp_install_key);
      return await crypto.subtle.importKey("raw", raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    } catch {
      // Fallback to fresh key if corrupted
    }
  }

  const newKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const exported = await crypto.subtle.exportKey("raw", newKey);
  await new Promise((resolve) => chrome.storage.local.set({ pp_install_key: Array.from(new Uint8Array(exported)) }, resolve));
  return newKey;
}

async function encryptData(text) {
  if (!text) return "";
  try {
    const key = await getOrCreateInstallationKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(text);
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
    const combined = new Uint8Array(iv.length + ciphertext.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(ciphertext), iv.length);
    return btoa(String.fromCharCode(...combined));
  } catch (e) {
    console.error("[Prompt+ Crypto] Encryption failed:", e);
    return "";
  }
}

async function decryptData(encryptedB64) {
  if (!encryptedB64) return "";
  try {
    const key = await getOrCreateInstallationKey();
    const combined = Uint8Array.from(atob(encryptedB64), (c) => c.charCodeAt(0));
    const iv = combined.slice(0, 12);
    const ciphertext = combined.slice(12);
    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    return new TextDecoder().decode(decrypted);
  } catch (e) {
    console.error("[Prompt+ Crypto] Decryption failed:", e);
    return "";
  }
}

// ---------- Context Menu Setup ----------
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime.lastError;
    try {
      chrome.contextMenus.create({
        id: "pp-enhance-selection",
        title: "⚡ Enhance with Prompt+ AI Architect",
        contexts: ["selection"],
      }, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // Ignore duplicate context menu errors on reload
    }
  });
  ensureHealthAlarm();
});

if (chrome.runtime.onStartup) {
  chrome.runtime.onStartup.addListener(() => {
    ensureHealthAlarm();
  });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "pp-enhance-selection" && info.selectionText && tab?.id) {
    chrome.tabs.sendMessage(tab.id, {
      action: "enhanceSelection",
      text: info.selectionText,
    }).catch(() => {});
  }
});

// ---------- Keyboard Shortcut Commands ----------
chrome.commands.onCommand.addListener((command) => {
  if (command === "enhance-prompt") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs?.[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { action: "openEnhancePanel" }).catch(() => {});
      }
    });
  }
});

// ---------- Web Auth Session Detection & Sync ----------
async function checkWebAuth() {
  const existingToken = await getStoredExtensionToken();
  for (const baseUrl of API_URLS) {
    try {
      const headers = {
        "Content-Type": "application/json",
        "X-PromptPlus-Client": "chrome-extension",
        "X-Requested-With": "XMLHttpRequest",
      };
      if (existingToken) {
        headers.Authorization = `Bearer ${existingToken}`;
      }

      const res = await fetch(`${baseUrl}/api/v1/auth/extension-sync`, {
        method: "GET",
        headers,
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        if (data.authenticated) {
          const sessionPayload = {
            ...data,
            extensionToken: data.extensionToken || existingToken || null,
          };
          await new Promise((resolve) => chrome.storage.local.set({ pp_web_session: sessionPayload }, resolve));
          return sessionPayload;
        }
        await new Promise((resolve) => chrome.storage.local.remove("pp_web_session", resolve));
        return data;
      }
    } catch {
      // Try next URL
    }
  }

  // Check cached session if network fetch failed
  const cached = await new Promise((resolve) => {
    chrome.storage.local.get("pp_web_session", (d) => resolve(d?.pp_web_session || null));
  });

  return cached || { authenticated: false };
}

// ---------- Message Router Handler ----------
let cachedWorkingUrl = null;

// Every secret-bearing request iterates this list, so the HTTPS filter is the
// single place that keeps credentials off plaintext hosts.
function getTargetUrls() {
  const urls = cachedWorkingUrl ? [cachedWorkingUrl, ...API_URLS] : API_URLS;
  return [...new Set(urls)].filter((url) => url.startsWith("https://"));
}

// Validate that an incoming message originated from an internal extension page (popup, options, sidepanel)
function isInternalExtensionSender(sender) {
  if (!sender || sender.id !== chrome.runtime.id) return false;
  const extOrigin = chrome.runtime.getURL("");
  return typeof sender.url === "string" && sender.url.startsWith(extOrigin);
}

// Allowed web origins for session syncing (production only; localhost is not a
// trusted sender because it can run untrusted local code).
const ALLOWED_WEB_ORIGINS = ["https://prompt-plus-three.vercel.app"];

function isTrustedWebSender(sender) {
  if (!sender || sender.id !== chrome.runtime.id) return false;
  if (!sender.url) return false;
  try {
    const origin = new URL(sender.url).origin;
    return ALLOWED_WEB_ORIGINS.includes(origin);
  } catch {
    return false;
  }
}

// ---------- Direct BYOK Cloud Provider Routing ----------
const RETIRED_MODEL_ERROR = "This model was retired. Retry with Auto or use On-device.";
const UNAUTHENTICATED_CLOUD_ERROR = "Sign in to Prompt+ or add your own API key in Settings to use Cloud mode.";

const PROVIDER_DISPLAY_NAMES = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google Gemini",
  openrouter: "OpenRouter",
  nvidia: "NVIDIA",
};

const DIRECT_AUTO_MODELS = {
  openai: "gpt-4o-mini",
  anthropic: "claude-sonnet-4-5-20250929",
  google: "gemini-2.5-flash",
  openrouter: "deepseek/deepseek-chat",
  nvidia: "meta/llama-3.3-70b-instruct",
};

const STATIC_CATALOG_MODEL_MAP = {
  "openrouter-nemotron-free": { provider: "openrouter", rawModel: "nvidia/nemotron-3.5-super-vl:free", name: "Nemotron 3.5 Super VL" },
  "openrouter-gemini-38-flash": { provider: "openrouter", rawModel: "google/gemini-3.8-flash", name: "Gemini 3.8 Flash" },
  "openrouter-gemini-25-flash-lite": { provider: "openrouter", rawModel: "google/gemini-2.5-flash-lite", name: "Gemini 2.5 Flash Lite" },
  "openrouter-deepseek-r1": { provider: "openrouter", rawModel: "deepseek/deepseek-r1-0528", name: "DeepSeek R1" },
  "openrouter-deepseek-v3": { provider: "openrouter", rawModel: "deepseek/deepseek-chat", name: "DeepSeek V3" },
  "openrouter-claude-sonnet-45": { provider: "openrouter", rawModel: "anthropic/claude-sonnet-4.5", name: "Claude Sonnet 4.5" },
  "openrouter-qwen25-coder-32b": { provider: "openrouter", rawModel: "qwen/qwen-2.5-coder-32b-instruct", name: "Qwen 2.5 Coder 32B" },
  "openrouter-llama-33-70b": { provider: "openrouter", rawModel: "meta-llama/llama-3.3-70b-instruct", name: "Llama 3.3 70B" },
  "nvidia-llama33-70b": { provider: "nvidia", rawModel: "meta/llama-3.3-70b-instruct", name: "Llama 3.3 70B NIM" },
  "nvidia-llama31-405b": { provider: "nvidia", rawModel: "meta/llama-3.1-405b-instruct", name: "Llama 3.1 405B Ultra" },
  "nvidia-nemotron-70b": { provider: "nvidia", rawModel: "nvidia/llama-3.1-nemotron-70b-instruct", name: "Nemotron 70B Super" },
  "nvidia-nemotron-340b": { provider: "nvidia", rawModel: "nvidia/nemotron-4-340b-instruct", name: "Nemotron 4 340B" },
  "nvidia-gemma2-27b": { provider: "nvidia", rawModel: "google/gemma-2-27b-it", name: "Gemma 2 27B NIM" },
  "nvidia-gemma2-9b": { provider: "nvidia", rawModel: "google/gemma-2-9b-it", name: "Gemma 2 9B NIM" },
  "nvidia-mistral-large": { provider: "nvidia", rawModel: "mistralai/mistral-large-2-instruct", name: "Mistral Large 2 NIM" },
  "nvidia-mixtral-8x22b": { provider: "nvidia", rawModel: "mistralai/mixtral-8x22b-instruct-v0.1", name: "Mixtral 8x22B MoE" },
  "openai-gpt4o": { provider: "openai", rawModel: "gpt-4o", name: "GPT-4o" },
  "openai-gpt4o-mini": { provider: "openai", rawModel: "gpt-4o-mini", name: "GPT-4o Mini" },
  "openai-o3-mini": { provider: "openai", rawModel: "o3-mini", name: "o3-Mini" },
  "openai-o1": { provider: "openai", rawModel: "o1", name: "o1" },
  "openai-gpt45": { provider: "openai", rawModel: "gpt-4.5-preview", name: "GPT-4.5" },
  "anthropic-claude-35-sonnet": { provider: "anthropic", rawModel: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet" },
  "anthropic-claude-35-haiku": { provider: "anthropic", rawModel: "claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku" },
  "anthropic-claude-3-opus": { provider: "anthropic", rawModel: "claude-3-opus-20240229", name: "Claude 3 Opus" },
  "anthropic-claude-37-sonnet": { provider: "anthropic", rawModel: "claude-3-7-sonnet-20250219", name: "Claude 3.7 Sonnet" },
  "google-gemini-38-flash": { provider: "google", rawModel: "gemini-3.8-flash", name: "Gemini 3.8 Flash" },
  "google-gemini-25-pro": { provider: "google", rawModel: "gemini-2.5-pro", name: "Gemini 2.5 Pro" },
  "google-gemini-25-flash": { provider: "google", rawModel: "gemini-2.5-flash", name: "Gemini 2.5 Flash" },
};

let cachedCatalogModels = null;

function resolveDirectModel(provider, requestedModel) {
  if (!requestedModel || requestedModel.toLowerCase() === "auto") {
    const rawModel = DIRECT_AUTO_MODELS[provider];
    return { rawModel, modelLabel: rawModel, retired: false };
  }

  const trimmed = requestedModel.replace(/::(openrouter|nvidia|openai|anthropic|google)$/i, "").trim();

  if (cachedCatalogModels && typeof cachedCatalogModels === "object") {
    const list = Array.isArray(cachedCatalogModels[provider]) ? cachedCatalogModels[provider] : [];
    const match = list.find((m) => m && (m.id === trimmed || m.rawModel === trimmed));
    if (match) {
      if (match.availability === "deprecated") {
        return { rawModel: match.rawModel || trimmed, modelLabel: match.name || trimmed, retired: true };
      }
      const raw = match.rawModel || match.id || trimmed;
      return { rawModel: raw, modelLabel: match.name || raw, retired: false };
    }
  }

  const staticEntry = STATIC_CATALOG_MODEL_MAP[trimmed];
  if (staticEntry && staticEntry.provider === provider) {
    return { rawModel: staticEntry.rawModel, modelLabel: staticEntry.name || staticEntry.rawModel, retired: false };
  }

  for (const entry of Object.values(STATIC_CATALOG_MODEL_MAP)) {
    if (entry.provider === provider && entry.rawModel === trimmed) {
      return { rawModel: entry.rawModel, modelLabel: entry.name || entry.rawModel, retired: false };
    }
  }

  return { rawModel: trimmed, modelLabel: trimmed, retired: false };
}

function normalizeContextRules(activeContext) {
  if (!activeContext) return [];
  const items = Array.isArray(activeContext) ? activeContext : [activeContext];
  return items
    .map((item) => (typeof item === "string" ? item.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "").trim() : ""))
    .filter(Boolean);
}

function buildArchitectPrompts(text, tone, level, activeContext) {
  const safeInput = typeof text === "string" ? text.trim() : "";
  const contextRules = normalizeContextRules(activeContext);
  const resolvedLevel = ["quick", "deep", "expert"].includes(level) ? level : "deep";

  const systemPrompt = resolvedLevel === "quick"
    ? `You are the Prompt+ Optimization Engine — an elite AI prompt architect.
Transform the user's raw input into a clean, highly effective, ready-to-use prompt in fluent prose.
Establish the expert persona and core objective immediately, weave context, tone, and constraints seamlessly, and specify the deliverable clearly.
Output ONLY the finished prompt. No conversational filler, no XML tags, and no surrounding markdown code fences.`
    : `You are the Prompt+ Optimization Engine — an elite AI prompt architect.
Transform raw, informal, or incomplete user requests into an authoritative, production-grade prompt.

CORE PRINCIPLES:
1. Write in natural, authoritative prose rather than a robotic checklist or pseudo-code tags.
2. Never output XML tags (<role>, <constraints>) or bracketed priority tags ([CRITICAL], [HIGH]).
3. Establish the expert role and core domain authority immediately, articulate the objective and scope, detail execution standards and constraints, and specify the output format.
4. Preserve every explicit entity, variable, and technical detail from the user's input.
5. Output ONLY the finished prompt ready for direct execution. No conversational filler, preambles, or surrounding markdown code fences.`;

  const contextSection = contextRules.length > 0
    ? `\n\n[ACTIVE CONTEXT RULES]\n${contextRules.map((rule) => `- ${rule}`).join("\n")}`
    : "";

  const userPrompt = `Transform this raw user input into an elite, ready-to-execute Master Prompt for AI models:
"${safeInput}"

[COMPILATION METADATA]
- Tone Profile: ${tone || "Clear, Authoritative & Direct"}
- Output Depth: ${resolvedLevel}${contextSection}

OUTPUT ONLY THE FINAL MASTER PROMPT. DO NOT INCLUDE INTRODUCTORY OR CONVERSATIONAL ANNOUNCEMENTS.`;

  return { systemPrompt, userPrompt };
}

function cleanCloudPromptOutput(rawText) {
  if (!rawText || typeof rawText !== "string") return "";
  let text = rawText.trim();

  // Strip wrapping markdown code fences (e.g. ```markdown ... ``` or ``` ... ```)
  if (/^```[\w-]*\s*\n?/.test(text) && /\n?```$/.test(text)) {
    text = text.replace(/^```[\w-]*\s*\n?/, "").replace(/\n?```$/, "").trim();
  }

  // Strip common conversational announcement intros
  const introRegex = /^(?:here\s+(?:is|are)\s+(?:a|an|the|your)?\s*(?:enhanced|optimized|master|compiled)?\s*prompt[^\n]*\n*|sure[!,.]?\s*here[^\n]*\n*|certainly[!,.]?\s*here[^\n]*\n*)/i;
  while (introRegex.test(text)) {
    text = text.replace(introRegex, "").trim();
  }

  return text.replace(/\n{3,}/g, "\n\n").trim();
}

function isRetiredModelErrorMessage(message) {
  return /is no longer available|not found|deprecated|\b404\b|model_not_found|does not exist/i.test(String(message || ""));
}

async function callDirectProvider({ provider, apiKey, model, text, tone, level, activeContext }) {
  const providerName = PROVIDER_DISPLAY_NAMES[provider] || provider;
  const resolved = resolveDirectModel(provider, model);
  if (resolved.retired) {
    return {
      success: false,
      error: RETIRED_MODEL_ERROR,
      errorCode: "model_retired",
      status: 400,
      provider,
    };
  }

  const targetModel = resolved.rawModel;
  const { systemPrompt, userPrompt } = buildArchitectPrompts(text, tone, level, activeContext);

  let url = "";
  let headers = { "Content-Type": "application/json" };
  let body = null;

  if (provider === "openai") {
    url = "https://api.openai.com/v1/chat/completions";
    headers.Authorization = `Bearer ${apiKey}`;
    const isReasoning = /^o[13]/i.test(targetModel);
    body = {
      model: targetModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      ...(isReasoning ? { max_completion_tokens: 1200 } : { temperature: 0.7, max_tokens: 1200 }),
    };
  } else if (provider === "anthropic") {
    url = "https://api.anthropic.com/v1/messages";
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
    headers["anthropic-dangerous-direct-browser-access"] = "true";
    body = {
      model: targetModel,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
      max_tokens: 1200,
      temperature: 0.7,
    };
  } else if (provider === "google") {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 1200 },
    };
  } else if (provider === "openrouter") {
    url = "https://openrouter.ai/api/v1/chat/completions";
    headers.Authorization = `Bearer ${apiKey}`;
    headers["HTTP-Referer"] = "https://prompt-plus-three.vercel.app";
    headers["X-Title"] = "Prompt+";
    body = {
      model: targetModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.7,
      max_tokens: 1200,
    };
  } else if (provider === "nvidia") {
    url = "https://integrate.api.nvidia.com/v1/chat/completions";
    headers.Authorization = `Bearer ${apiKey}`;
    body = {
      model: targetModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.7,
      max_tokens: 1200,
    };
  } else {
    return {
      success: false,
      error: "Unsupported provider.",
      status: 400,
      provider,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const resData = await res.json().catch(() => ({}));

    if (!res.ok) {
      const apiErrMsg = resData?.error?.message || resData?.message || "";
      if (res.status === 401 || res.status === 403) {
        return {
          success: false,
          error: `Invalid ${providerName} API key. Check your key in Settings.`,
          status: res.status,
          provider,
        };
      }
      if (res.status === 402 || res.status === 429) {
        const retryAfter = res.headers.get("Retry-After");
        const error = res.status === 402
          ? `Quota or billing limit exceeded for ${providerName}.`
          : retryAfter
            ? `Quota or rate limit exceeded for ${providerName}. Retry in ${retryAfter}s.`
            : `Quota or rate limit exceeded for ${providerName}.`;
        return {
          success: false,
          error,
          status: res.status,
          provider,
        };
      }
      if (res.status === 404 || isRetiredModelErrorMessage(apiErrMsg)) {
        return {
          success: false,
          error: RETIRED_MODEL_ERROR,
          errorCode: "model_retired",
          status: res.status,
          provider,
        };
      }
      return {
        success: false,
        error: apiErrMsg || `${providerName} API error (${res.status}).`,
        status: res.status,
        provider,
      };
    }

    let rawContent = "";
    if (provider === "anthropic") {
      rawContent = Array.isArray(resData?.content)
        ? resData.content.map((part) => part?.text || "").join("")
        : "";
    } else if (provider === "google") {
      rawContent = Array.isArray(resData?.candidates?.[0]?.content?.parts)
        ? resData.candidates[0].content.parts.map((part) => part?.text || "").join("")
        : "";
    } else {
      rawContent = resData?.choices?.[0]?.message?.content || "";
    }

    const cleaned = cleanCloudPromptOutput(rawContent);
    if (!cleaned) {
      return {
        success: false,
        error: `${providerName} returned an empty response. Please retry.`,
        status: 502,
        provider,
      };
    }

    return {
      success: true,
      enhanced: cleaned,
      model: targetModel,
      modelLabel: resolved.modelLabel || targetModel,
      provider,
    };
  } catch (err) {
    clearTimeout(timeout);
    const isTimeout = err?.name === "AbortError" || err?.name === "TimeoutError";
    return {
      success: false,
      error: isTimeout
        ? `Request to ${providerName} timed out. Please retry or use On-device.`
        : `Could not reach ${providerName}: ${err?.message || "Network error"}`,
      status: 0,
      provider,
    };
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "enhancePrompt") {
    (async () => {
      try {
        const data = await new Promise((resolve) => chrome.storage.local.get(STORAGE_KEY, resolve));
        const settings = data?.[STORAGE_KEY] || {};
        let apiKey = "";
        let resolvedProvider = null;

        const providerUtils = getProviderUtils();
        const normalizeKey = typeof providerUtils.normalizeApiKey === "function"
          ? (k) => providerUtils.normalizeApiKey(k)
          : (k) => (typeof k === "string" ? k.trim() : "");

        if (typeof request.apiKey === "string" && request.apiKey.trim()) {
          apiKey = normalizeKey(request.apiKey);
        } else if (settings.apiKeyEnc) {
          apiKey = normalizeKey(await decryptData(settings.apiKeyEnc));
        } else if (settings.apiKey) {
          apiKey = normalizeKey(settings.apiKey);
        }

        const rawRequestModel = typeof request.model === "string" ? request.model.trim() : "";
        const rawSettingsModel = typeof settings.model === "string" ? settings.model.trim() : "";
        const requestedModel = rawRequestModel && rawRequestModel.toLowerCase() !== "auto"
          ? rawRequestModel
          : rawSettingsModel;
        const effectiveModel = requestedModel && requestedModel.toLowerCase() !== "auto" ? requestedModel : undefined;

        const inferProviderFromModel = (modelRef) => {
          if (!modelRef) return null;
          const clean = modelRef.replace(/::(openrouter|nvidia|openai|anthropic|google)$/i, "").trim();
          const staticHit = STATIC_CATALOG_MODEL_MAP[clean];
          if (staticHit?.provider) return staticHit.provider;
          if (cachedCatalogModels && typeof cachedCatalogModels === "object") {
            for (const [prov, list] of Object.entries(cachedCatalogModels)) {
              if (Array.isArray(list) && list.some((m) => m && (m.id === clean || m.rawModel === clean))) {
                return prov;
              }
            }
          }
          if (/^(gpt-|o1|o3|o4)/i.test(clean)) return "openai";
          if (/^claude-/i.test(clean)) return "anthropic";
          if (/^gemini-/i.test(clean)) return "google";
          if (clean.includes("/")) return "openrouter";
          return null;
        };

        const explicitProvider = request.provider || settings.provider || null;
        const detectedProvider = apiKey ? providerUtils.detectProvider(apiKey) : null;
        resolvedProvider = explicitProvider || detectedProvider || inferProviderFromModel(effectiveModel) || null;

        if (apiKey && (!resolvedProvider || !providerUtils.SUPPORTED_PROVIDERS.includes(resolvedProvider))) {
          sendResponse({
            success: false,
            error: "Unknown API key provider. Please select a supported provider in Settings.",
            status: 400,
            provider: resolvedProvider,
          });
          return;
        }

        const activeContext = request.activeContext ?? request.context ?? undefined;
        const requestId = typeof request.requestId === "string" && request.requestId.trim()
          ? request.requestId.trim()
          : null;
        const draftRevision = Number.isInteger(request.draftRevision) ? request.draftRevision : null;

        if (requestId) {
          await sessionStorageSet({
            [PENDING_ENHANCE_SESSION_KEY]: {
              requestId,
              draftRevision,
              startedAt: Date.now(),
            },
          });
        }

        const clearPendingSession = async (resultPayload) => {
          if (!requestId) return;
          await sessionStorageSet({ [PENDING_ENHANCE_SESSION_KEY]: null });
          if (!resultPayload?.enhanced) return;
          await queueWorkspaceState(async () => {
            const ws = getWorkspaceStateUtils();
            const stored = await localStorageGet(WORKSPACE_STATE_KEY);
            const rawCurrent = stored?.[WORKSPACE_STATE_KEY];
            if (!rawCurrent || typeof rawCurrent !== "object") return;
            const current = ws.normalizeState(rawCurrent);
            const targetRev = draftRevision !== null ? draftRevision : current.revision;
            if (ws.canAcceptResult(current, targetRev, requestId)) {
              const nextState = {
                ...current,
                result: resultPayload.enhanced,
                resultRevision: targetRev,
                resultSource: resultPayload.source || "",
                modelLabel: resultPayload.modelLabel || "",
                fallbackReason: resultPayload.fallbackReason || "",
                updatedAt: Date.now(),
              };
              await localStorageSet({ [WORKSPACE_STATE_KEY]: nextState });
            }
          }).catch(() => {});
        };

        // Direct BYOK path: call provider API directly from background.js
        if (apiKey && resolvedProvider) {
          const directResult = await callDirectProvider({
            provider: resolvedProvider,
            apiKey,
            model: effectiveModel,
            text: request.text || "",
            tone: request.tone,
            level: request.level || "deep",
            activeContext,
          });

          if (!directResult.success) {
            await clearPendingSession({ error: directResult.error });
            sendResponse({
              success: false,
              error: directResult.error,
              ...(directResult.errorCode ? { errorCode: directResult.errorCode } : {}),
              status: directResult.status || 0,
              provider: resolvedProvider,
            });
            return;
          }

          const formattedSource = `Cloud · ${directResult.modelLabel}`;
          await clearPendingSession({
            enhanced: directResult.enhanced,
            source: formattedSource,
            modelLabel: directResult.modelLabel,
          });

          sendResponse({
            success: true,
            fallback: false,
            modelLabel: directResult.modelLabel,
            data: {
              enhanced: directResult.enhanced,
              source: "llm",
              model: directResult.model,
              modelLabel: directResult.modelLabel,
              provider: resolvedProvider,
              fallback: false,
            },
          });
          return;
        }

        // No BYOK key: call Prompt+ backend /api/v1/extension/enhance
        const payload = {
          text: request.text || "",
          provider: resolvedProvider || undefined,
          ...(effectiveModel ? { model: effectiveModel } : {}),
          tokenSaver: request.tokenSaver || settings.tokenSaver || false,
          level: request.level || "deep",
          tone: request.tone || undefined,
          ...(activeContext !== undefined ? { activeContext } : {}),
        };

        const extensionToken = await getStoredExtensionToken();
        const targetUrls = getTargetUrls();
        let lastErr = "";
        let lastStatus = 0;
        let lastErrorCode;

        for (const baseUrl of targetUrls) {
          const url = `${baseUrl}/api/v1/extension/enhance`;

          try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 20000);
            const headers = {
              "Content-Type": "application/json",
              "X-PromptPlus-Client": "chrome-extension",
              "X-Requested-With": "XMLHttpRequest",
            };
            if (extensionToken) {
              headers.Authorization = `Bearer ${extensionToken}`;
            }

            const res = await fetch(url, {
              method: "POST",
              headers,
              credentials: "include",
              body: JSON.stringify(payload),
              signal: controller.signal,
            });
            clearTimeout(timeout);

            const resData = await res.json().catch(() => ({}));

            if (!res.ok) {
              lastStatus = res.status;
              const errCode = resData.errorCode || resData.code || resData.data?.errorCode || undefined;
              if (errCode) lastErrorCode = errCode;
              if (res.status === 429) {
                const retryAfter = res.headers.get("Retry-After");
                const errMsg = `Rate limited. Retry in ${retryAfter || 5}s.`;
                await clearPendingSession({ error: errMsg });
                sendResponse({
                  success: false,
                  error: errMsg,
                  ...(errCode ? { errorCode: errCode } : {}),
                  status: 429,
                  provider: resolvedProvider,
                });
                return;
              }
              lastErr = resData.error || `Server error (${res.status})`;
              // Do not retry other hosts on explicit 4xx validation/auth/provider errors
              if (res.status >= 400 && res.status < 500) {
                const fbReason = resData.fallbackReason || resData.data?.fallbackReason || undefined;
                await clearPendingSession({ error: lastErr });
                sendResponse({
                  success: false,
                  error: lastErr,
                  ...(errCode ? { errorCode: errCode } : {}),
                  ...(fbReason ? { fallbackReason: fbReason } : {}),
                  status: res.status,
                  provider: resolvedProvider,
                });
                return;
              }
              continue;
            }

            cachedWorkingUrl = baseUrl;
            const enhancedText = resData.data?.enhanced || resData.enhanced || "";
            const modelUsed = resData.data?.model || resData.model || "promptplus-v2";
            const modelLabel = resData.data?.modelLabel || resData.modelLabel || modelUsed;
            const providerUsed = resData.data?.provider || resData.provider || resolvedProvider || "cloud";
            const scoreUsed = resData.data?.score ?? resData.score ?? null;
            const isFallback = Boolean(resData.fallback ?? resData.data?.fallback);
            const fallbackReason = resData.fallbackReason || resData.data?.fallbackReason || undefined;
            const errorCode = resData.errorCode || resData.data?.errorCode || undefined;

            const isRealCloudResponse = Boolean(enhancedText) &&
              providerUsed !== "engine" &&
              providerUsed !== "local" &&
              modelUsed !== "promptplus-engine" &&
              !/algorithmic|promptplus-v2/.test(modelUsed);

            if ((isFallback && !isRealCloudResponse) || !isRealCloudResponse) {
              await clearPendingSession({ error: UNAUTHENTICATED_CLOUD_ERROR });
              sendResponse({
                success: false,
                error: UNAUTHENTICATED_CLOUD_ERROR,
                ...(errorCode ? { errorCode } : {}),
                status: 401,
                provider: resolvedProvider,
              });
              return;
            }

            const formattedSource = modelLabel
              ? `Cloud · ${modelLabel}`
              : `Cloud model${providerUsed ? ` (${providerUsed})` : ""}`;

            await clearPendingSession({
              enhanced: enhancedText,
              source: formattedSource,
              modelLabel,
              fallbackReason,
            });

            sendResponse({
              success: true,
              fallback: isFallback,
              ...(fallbackReason ? { fallbackReason } : {}),
              ...(errorCode ? { errorCode } : {}),
              modelLabel,
              data: {
                ...resData.data,
                enhanced: enhancedText,
                source: "llm",
                model: modelUsed,
                modelLabel,
                provider: providerUsed,
                score: scoreUsed,
                fallback: isFallback,
                ...(fallbackReason ? { fallbackReason } : {}),
                ...(errorCode ? { errorCode } : {}),
              },
            });
            return;
          } catch (err) {
            lastErr = err.name === "AbortError" ? "Request timed out. Please retry." : (err.message || "Connection failed");
            continue;
          }
        }

        const finalErr = lastErr || "Could not connect to Prompt+ server.";
        await clearPendingSession({ error: finalErr });
        sendResponse({
          success: false,
          error: finalErr,
          ...(lastErrorCode ? { errorCode: lastErrorCode } : {}),
          status: lastStatus || 0,
          provider: resolvedProvider,
        });
      } catch (err) {
        sendResponse({ success: false, error: err.message || "Enhancement failed.", status: 0, provider: null });
      }
    })();
    return true;
  }

  if (request.action === "saveToCloudPrompt") {
    (async () => {
      try {
        const { originalText, enhancedText, category, tone, score } = request;
        const extensionToken = await getStoredExtensionToken();
        const targetUrls = getTargetUrls();
        let lastStatus = 0;
        let lastErr = "";

        for (const baseUrl of targetUrls) {
          try {
            const headers = {
              "Content-Type": "application/json",
              "X-PromptPlus-Client": "chrome-extension",
              "X-Requested-With": "XMLHttpRequest",
            };
            if (extensionToken) {
              headers.Authorization = `Bearer ${extensionToken}`;
            }

            const res = await fetch(`${baseUrl}/api/v1/extension/save-prompt`, {
              method: "POST",
              headers,
              credentials: "include",
              body: JSON.stringify({
                originalText,
                enhancedText,
                category: category || "General",
                tone: tone || "code",
                score: score ?? null,
              }),
            });

            const data = await res.json().catch(() => ({}));
            if (res.ok && data.success) {
              sendResponse({ success: true, data: data.data });
              return;
            }
            lastStatus = res.status;
            if (data?.error) lastErr = data.error;
          } catch (err) {
            lastErr = err?.message || lastErr;
          }
        }
        sendResponse({
          success: false,
          error: lastStatus === 401
            ? "Please log in to Prompt+ Web to save prompts to Cloud."
            : (lastErr || "Please log in to Prompt+ Web to save prompts to Cloud."),
          status: lastStatus || 0,
        });
      } catch (err) {
        sendResponse({ success: false, error: err.message || "Save failed.", status: 0 });
      }
    })();
    return true;
  }

  if (request.action === "syncAuth") {
    (async () => {
      const authState = await checkWebAuth();
      sendResponse(authState);
    })();
    return true;
  }

  if (request.action === "disconnectAuth") {
    if (!isInternalExtensionSender(sender)) {
      sendResponse({ success: false, error: "Unauthorized sender" });
      return true;
    }
    chrome.storage.local.remove("pp_web_session", () => {
      sendResponse({ success: true });
    });
    return true;
  }

  if (request.action === "saveApiKey") {
    if (!isInternalExtensionSender(sender)) {
      sendResponse({ success: false, error: "Unauthorized sender" });
      return true;
    }
    (async () => {
      const providerUtils = getProviderUtils();
      const normalizeKey = typeof providerUtils.normalizeApiKey === "function"
        ? (k) => providerUtils.normalizeApiKey(k)
        : (k) => (typeof k === "string" ? k.trim() : "");
      const rawKey = typeof request.apiKey === "string" ? normalizeKey(request.apiKey) : "";
      const requestedModel = typeof request.model === "string" && request.model.trim()
        ? request.model.trim()
        : undefined;

      if (request.keepExistingKey && !rawKey) {
        chrome.storage.local.get(STORAGE_KEY, async (data) => {
          const cur = data[STORAGE_KEY] || {};
          if (request.provider !== undefined) {
            if (request.provider && providerUtils.SUPPORTED_PROVIDERS.includes(request.provider)) {
              cur.provider = request.provider;
            } else {
              const existingRaw = cur.apiKeyEnc ? await decryptData(cur.apiKeyEnc) : (cur.apiKey || "");
              const reDetected = existingRaw ? providerUtils.detectProvider(existingRaw) : null;
              cur.provider = reDetected || cur.provider || null;
            }
          }
          if (requestedModel !== undefined) {
            cur.model = requestedModel;
          } else if (!cur.model) {
            cur.model = "auto";
          }
          chrome.storage.local.set({ [STORAGE_KEY]: cur }, () => {
            sendResponse({
              success: true,
              provider: cur.provider || null,
              model: cur.model || "auto",
              last4: cur.apiKeyLast4 || "",
            });
          });
        });
        return;
      }

      if (!rawKey) {
        sendResponse({ success: false, error: "API key cannot be empty." });
        return;
      }

      const encryptedKey = await encryptData(rawKey);
      if (!encryptedKey) {
        sendResponse({ success: false, error: "Failed to encrypt API key. Previous key kept." });
        return;
      }

      const detected = providerUtils.detectProvider(rawKey);
      const provider = (request.provider && providerUtils.SUPPORTED_PROVIDERS.includes(request.provider))
        ? request.provider
        : detected;
      const last4 = providerUtils.maskKeyLast4(rawKey);

      chrome.storage.local.get(STORAGE_KEY, (data) => {
        const cur = data[STORAGE_KEY] || {};
        cur.apiKeyEnc = encryptedKey;
        cur.apiKey = "";
        cur.provider = provider || null;
        cur.apiKeyLast4 = last4;
        if (requestedModel !== undefined) {
          cur.model = requestedModel;
        } else if (!cur.model) {
          cur.model = "auto";
        }
        chrome.storage.local.set({ [STORAGE_KEY]: cur }, () => {
          sendResponse({
            success: true,
            provider: cur.provider,
            model: cur.model || "auto",
            last4,
          });
        });
      });
    })();
    return true;
  }

  if (request.action === "saveSettings") {
    if (!isInternalExtensionSender(sender)) {
      sendResponse({ success: false, error: "Unauthorized sender" });
      return true;
    }
    const providerUtils = getProviderUtils();
    chrome.storage.local.get(STORAGE_KEY, (data) => {
      const cur = data[STORAGE_KEY] || {};
      if (request.provider !== undefined) {
        cur.provider = (request.provider && providerUtils.SUPPORTED_PROVIDERS.includes(request.provider))
          ? request.provider
          : null;
      }
      if (request.model !== undefined) {
        cur.model = typeof request.model === "string" && request.model.trim()
          ? request.model.trim()
          : "auto";
      } else if (!cur.model) {
        cur.model = "auto";
      }
      if (request.tokenSaver !== undefined) {
        cur.tokenSaver = Boolean(request.tokenSaver);
      }
      chrome.storage.local.set({ [STORAGE_KEY]: cur }, () => {
        sendResponse({
          success: true,
          provider: cur.provider || null,
          model: cur.model || "auto",
          tokenSaver: Boolean(cur.tokenSaver),
        });
      });
    });
    return true;
  }

  if (request.action === "getApiKeyMeta") {
    if (!isInternalExtensionSender(sender)) {
      sendResponse({ hasKey: false, provider: null, model: "auto", last4: "", maskedKey: "", error: "Unauthorized sender" });
      return true;
    }
    (async () => {
      chrome.storage.local.get(STORAGE_KEY, async (data) => {
        const settings = data[STORAGE_KEY] || {};
        let rawKey = "";
        if (settings.apiKeyEnc) {
          rawKey = await decryptData(settings.apiKeyEnc);
        } else if (settings.apiKey) {
          rawKey = settings.apiKey;
        }
        const providerUtils = getProviderUtils();
        const hasKey = Boolean(rawKey);
        const provider = settings.provider || (hasKey ? providerUtils.detectProvider(rawKey) : null);
        const model = typeof settings.model === "string" && settings.model.trim() ? settings.model.trim() : "auto";
        const last4 = hasKey ? (settings.apiKeyLast4 || providerUtils.maskKeyLast4(rawKey)) : "";
        const maskedKey = last4 ? `••••${last4}` : "";
        sendResponse({ hasKey, provider, model, last4, maskedKey });
      });
    })();
    return true;
  }

  if (request.action === "getCatalogModels") {
    (async () => {
      const targetUrls = getTargetUrls();
      for (const baseUrl of targetUrls) {
        try {
          const res = await fetch(`${baseUrl}/api/v1/extension/models`, {
            method: "GET",
            headers: { "X-PromptPlus-Client": "chrome-extension" },
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) continue;
          const resData = await res.json().catch(() => null);
          const grouped = resData?.modelsByProvider || resData?.providers || resData?.models || resData?.data?.modelsByProvider || resData?.data?.models;
          if (grouped && typeof grouped === "object") {
            cachedWorkingUrl = baseUrl;
            cachedCatalogModels = grouped;
            sendResponse({ success: true, modelsByProvider: grouped, offline: false });
            return;
          }
        } catch {
          // Try next URL
        }
      }
      sendResponse({ success: true, modelsByProvider: DEFAULT_CATALOG_MODELS, offline: true });
    })();
    return true;
  }

  if (request.action === "getWorkspaceState") {
    if (!isInternalExtensionSender(sender)) {
      sendResponse({ success: false, error: "Unauthorized sender" });
      return true;
    }
    queueWorkspaceState(async () => {
      const ws = getWorkspaceStateUtils();
      const stored = await localStorageGet([WORKSPACE_STATE_KEY, POPUP_LEGACY_DRAFT_KEY, PANEL_LEGACY_DRAFT_KEY]);
      const rawState = stored?.[WORKSPACE_STATE_KEY];
      let state;
      let conflict = false;
      let recoverable = [];

      if (rawState && typeof rawState === "object") {
        state = ws.normalizeState(rawState);
      } else {
        const migration = ws.migrateLegacyDrafts(stored?.[POPUP_LEGACY_DRAFT_KEY], stored?.[PANEL_LEGACY_DRAFT_KEY]);
        state = migration.state;
        conflict = migration.conflict;
        recoverable = migration.recoverable;
        if (!conflict && (stored?.[POPUP_LEGACY_DRAFT_KEY] || stored?.[PANEL_LEGACY_DRAFT_KEY])) {
          await localStorageSet({ [WORKSPACE_STATE_KEY]: state });
        }
      }

      if (state.pendingRequestId) {
        const sessionData = await sessionStorageGet(PENDING_ENHANCE_SESSION_KEY);
        const pending = sessionData?.[PENDING_ENHANCE_SESSION_KEY];
        if (!pending || pending.requestId !== state.pendingRequestId) {
          const hasCompletedResult = Boolean(state.result && state.resultRevision === state.revision);
          state = ws.bumpRevision(state, {
            pendingRequestId: null,
            fallbackReason: hasCompletedResult
              ? state.fallbackReason
              : (state.fallbackReason || "Enhancement interrupted by worker restart. Please retry."),
          });
          await localStorageSet({ [WORKSPACE_STATE_KEY]: state });
        }
      }

      sendResponse({ success: true, state, conflict, recoverable });
    }).catch((err) => {
      sendResponse({ success: false, error: err?.message || "Failed to load workspace state" });
    });
    return true;
  }

  if (request.action === "updateWorkspaceState") {
    if (!isInternalExtensionSender(sender)) {
      sendResponse({ success: false, error: "Unauthorized sender" });
      return true;
    }
    queueWorkspaceState(async () => {
      const ws = getWorkspaceStateUtils();
      const stored = await localStorageGet(WORKSPACE_STATE_KEY);
      const current = stored?.[WORKSPACE_STATE_KEY] ? ws.normalizeState(stored[WORKSPACE_STATE_KEY]) : null;
      const incoming = request.state || request.patch || request;
      const checkCandidate = Number.isInteger(request.baseRevision)
        ? { ...incoming, baseRevision: request.baseRevision }
        : incoming;

      if (!ws.canApplyUpdate(current, checkCandidate)) {
        sendResponse({
          success: false,
          stale: true,
          error: "Stale workspace revision",
          state: current || ws.createEmptyState(),
        });
        return;
      }

      const patch = { ...(request.patch || request.state || {}) };
      delete patch.baseRevision;
      const nextState = ws.bumpRevision(current, patch);
      await localStorageSet({ [WORKSPACE_STATE_KEY]: nextState });
      if (patch.pendingRequestId !== undefined) {
        await sessionStorageSet({
          [PENDING_ENHANCE_SESSION_KEY]: nextState.pendingRequestId
            ? { requestId: nextState.pendingRequestId, draftRevision: nextState.revision, startedAt: Date.now() }
            : null,
        });
      }
      chrome.runtime.sendMessage({ action: "workspaceStateChanged", state: nextState }).catch(() => {});
      sendResponse({ success: true, state: nextState });
    }).catch((err) => {
      sendResponse({ success: false, error: err?.message || "Failed to update workspace state" });
    });
    return true;
  }

  if (request.action === "handoffToPanel") {
    if (!isInternalExtensionSender(sender)) {
      sendResponse({ success: false, error: "Unauthorized sender" });
      return true;
    }
    queueWorkspaceState(async () => {
      const ws = getWorkspaceStateUtils();
      const stored = await localStorageGet(WORKSPACE_STATE_KEY);
      const current = stored?.[WORKSPACE_STATE_KEY] ? ws.normalizeState(stored[WORKSPACE_STATE_KEY]) : null;

      if (Number.isInteger(request.baseRevision) && current && request.baseRevision !== current.revision) {
        sendResponse({
          success: false,
          stale: true,
          error: "Stale workspace revision",
          state: current,
        });
        return;
      }

      const patch = { ...(request.patch || request.state || {}), handoffSource: request.source || "popup" };
      delete patch.baseRevision;
      const nextState = ws.bumpRevision(current, patch);
      await localStorageSet({ [WORKSPACE_STATE_KEY]: nextState });
      chrome.runtime.sendMessage({ action: "workspaceStateChanged", state: nextState }).catch(() => {});
      sendResponse({ success: true, state: nextState });
    }).catch((err) => {
      sendResponse({ success: false, error: err?.message || "Failed to handoff workspace state" });
    });
    return true;
  }

  if (request.action === "removeApiKey") {
    if (!isInternalExtensionSender(sender)) {
      sendResponse({ success: false, error: "Unauthorized sender" });
      return true;
    }
    chrome.storage.local.get(STORAGE_KEY, (data) => {
      const cur = data[STORAGE_KEY] || {};
      delete cur.apiKeyEnc;
      delete cur.apiKey;
      delete cur.apiKeyLast4;
      cur.provider = null;
      chrome.storage.local.set({ [STORAGE_KEY]: cur }, () => sendResponse({ success: true }));
    });
    return true;
  }

  if (request.action === "testApiKey") {
    if (!isInternalExtensionSender(sender)) {
      sendResponse({ success: false, error: "Unauthorized sender" });
      return true;
    }
    (async () => {
      try {
        const data = await new Promise((resolve) => chrome.storage.local.get(STORAGE_KEY, resolve));
        const settings = data?.[STORAGE_KEY] || {};
        let rawKey = typeof request.apiKey === "string" ? request.apiKey.trim() : "";
        if (!rawKey) {
          if (settings.apiKeyEnc) rawKey = await decryptData(settings.apiKeyEnc);
          else if (settings.apiKey) rawKey = settings.apiKey;
        }

        if (!rawKey) {
          sendResponse({ success: false, error: "No API key configured to test." });
          return;
        }

        const providerUtils = getProviderUtils();
        const provider = (request.provider && providerUtils.SUPPORTED_PROVIDERS.includes(request.provider))
          ? request.provider
          : (settings.provider || providerUtils.detectProvider(rawKey));

        if (!provider || !providerUtils.SUPPORTED_PROVIDERS.includes(provider)) {
          sendResponse({
            success: false,
            error: "Unknown provider. Select a supported provider before testing.",
            provider: null,
          });
          return;
        }

        const extensionToken = await getStoredExtensionToken();
        const targetUrls = getTargetUrls();

        for (const baseUrl of targetUrls) {
          try {
            const headers = {
              "Content-Type": "application/json",
              "X-PromptPlus-Client": "chrome-extension",
              "X-Requested-With": "XMLHttpRequest",
            };
            if (extensionToken) headers.Authorization = `Bearer ${extensionToken}`;

            const res = await fetch(`${baseUrl}/api/v1/api-keys/test`, {
              method: "POST",
              headers,
              credentials: "include",
              body: JSON.stringify({ provider, apiKey: rawKey }),
              signal: AbortSignal.timeout(8000),
            });
            const resData = await res.json().catch(() => ({}));
            if (res.ok && resData.success) {
              sendResponse({ success: true, provider, data: resData.data || { provider, status: "connected" } });
              return;
            }
            if (res.status !== 401) {
              sendResponse({ success: false, error: resData.error || `Key test failed (${res.status})`, status: res.status, provider });
              return;
            }
            break; // 401 -> fall back to direct provider probe
          } catch {
            // Try next URL or fall back to direct probe
          }
        }

        const probeFn = DIRECT_PROVIDER_PROBES[provider];
        if (!probeFn) {
          sendResponse({ success: false, error: "Unsupported provider.", provider });
          return;
        }
        const probe = probeFn(rawKey);
        const directRes = await fetch(probe.url, {
          method: "GET",
          headers: probe.headers,
          signal: AbortSignal.timeout(8000),
        });
        if (directRes.ok) {
          sendResponse({ success: true, provider, data: { provider, status: "connected" } });
          return;
        }
        const reason = directRes.status === 401 || directRes.status === 403
          ? `Provider (${provider}) rejected this key.`
          : `Provider (${provider}) returned HTTP ${directRes.status}.`;
        sendResponse({ success: false, error: reason, status: directRes.status, provider });
      } catch (err) {
        sendResponse({ success: false, error: err.message || "Key test failed." });
      }
    })();
    return true;
  }

  if (request.action === "getApiKey") {
    if (!isInternalExtensionSender(sender)) {
      sendResponse({ apiKey: "", error: "Unauthorized sender" });
      return true;
    }
    (async () => {
      chrome.storage.local.get(STORAGE_KEY, async (data) => {
        const settings = data[STORAGE_KEY] || {};
        let key = "";
        if (settings.apiKeyEnc) {
          key = await decryptData(settings.apiKeyEnc);
        } else if (settings.apiKey) {
          key = settings.apiKey;
        }
        sendResponse({ apiKey: key });
      });
    })();
    return true;
  }

  if (request.action === "saveSessionFromWeb") {
    if (!isTrustedWebSender(sender) && !isInternalExtensionSender(sender)) {
      sendResponse({ success: false, error: "Unauthorized sender" });
      return true;
    }
    if (request.authenticated === false) {
      chrome.storage.local.remove("pp_web_session", () => sendResponse({ success: true, authenticated: false }));
      return true;
    }
    (async () => {
      const existingToken = await getStoredExtensionToken();
      chrome.storage.local.set({
        pp_web_session: {
          authenticated: true,
          user: request.user,
          extensionToken: request.extensionToken || existingToken || null,
          quota: request.quota || null,
          connectedProviders: request.connectedProviders || [],
          savedBlocks: request.savedBlocks || [],
          recentPrompts: request.recentPrompts || [],
          syncedAt: new Date().toISOString(),
        },
      }, () => sendResponse({ success: true }));
    })();
    return true;
  }

  if (request.action === "openInWebStudio") {
    const rawPrompt = typeof request.prompt === "string" ? request.prompt.slice(0, MAX_STUDIO_PROMPT_CHARS) : "";
    const rawTone = typeof request.tone === "string" ? request.tone : "";
    const baseUrl = cachedWorkingUrl || API_URLS[0];
    const url = new URL("/dashboard/new", baseUrl);
    // The fragment is never sent to the server or included in Referer, so prompt
    // text stays out of access logs. The Studio reads and clears it on mount.
    if (rawPrompt) {
      const params = new URLSearchParams();
      params.set("prompt", rawPrompt);
      if (rawTone) params.set("tone", rawTone);
      url.hash = params.toString();
    }
    chrome.tabs.create({ url: url.toString() }, () => sendResponse({ success: true }));
    return true;
  }

  // ---------- Live Token Runway & Context State Tracking ----------
  if (request.action === "tokenUpdate") {
    queueTokenState(async () => {
      const tabId = sender.tab?.id;
      if (tabId == null) return;
      const conversationId = await conversationIdentity(sender.url || sender.tab.url || "");
      const number = (key) => Number.isFinite(request[key]) && request[key] >= 0 ? request[key] : 0;
      const data = {
        conversationId,
        platform: String(request.platform || "chat").slice(0, 40),
        modelName: String(request.modelName || "Unknown model").slice(0, 100),
        estimated: true,
        contextLimitKnown: request.contextLimitKnown === true,
        ...Object.fromEntries(["conversationTokens", "contextLimit", "tokensRemaining", "percentUsed", "turnCount", "userTokens", "aiTokens", "avgTokensPerTurn", "avgTokensPerExchange", "estimatedMessagesLeft", "largestTurnTokens"].map((key) => [key, number(key)])),
        burnRate: ["steady", "moderate", "heavy"].includes(request.burnRate) ? request.burnRate : "steady",
        lastUpdated: Date.now(),
      };
      conversationTokenState.set(tabId, data);
      await persistTokenState();
      chrome.runtime.sendMessage({ action: "tokenStateUpdate", data }).catch(() => {});
    }).then(() => sendResponse({ success: true })).catch(() => sendResponse({ success: false, error: "Token state unavailable" }));
    return true;
  }

  if (request.action === "getTokenState") {
    queueTokenState(async () => {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = tabs?.[0];
      const state = tab ? conversationTokenState.get(tab.id) : null;
      const matches = state && state.conversationId === await conversationIdentity(tab.url || "");
      sendResponse({ data: matches ? state : null });
    }).catch(() => sendResponse({ data: null }));
    return true;
  }

  // ---------- Connection Health & Latency Monitor ----------
  if (request.action === "getHealthStatus") {
    (async () => {
      // The popup asks once and never re-polls, so a cold worker must probe now
      // rather than answer "unknown" and leave the header reading "Not checked".
      const health = cachedHealthState.status === "unknown" ? await pingServerHealth() : cachedHealthState;
      sendResponse({ health });
    })();
    return true;
  }

  if (request.action === "triggerHealthCheck") {
    (async () => {
      const health = await pingServerHealth();
      sendResponse({ health });
    })();
    return true;
  }
});

// ---------- Real-Time Tab Token State & Notification Engine ----------
const conversationTokenState = new Map();

const TOKEN_SESSION_KEY = "pp_token_session_v1";
const tokenStateReady = chrome.storage.session.get(TOKEN_SESSION_KEY).then((stored) => {
  const snapshot = stored[TOKEN_SESSION_KEY];
  for (const [id, data] of snapshot?.tokens || []) conversationTokenState.set(id, data);
}).catch(() => {});
let tokenStateQueue = tokenStateReady;
function queueTokenState(operation) {
  const next = tokenStateQueue.then(operation);
  tokenStateQueue = next.catch(() => {});
  return next;
}
async function conversationIdentity(url) {
  const parsed = new URL(url || "https://unknown.invalid");
  const bytes = new TextEncoder().encode(parsed.origin + parsed.pathname);
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function persistTokenState() {
  await chrome.storage.session.set({ [TOKEN_SESSION_KEY]: { tokens: [...conversationTokenState] } });
}
// Clean up tab state on closed tabs
chrome.tabs.onRemoved.addListener((tabId) => {
  queueTokenState(async () => {
    conversationTokenState.delete(tabId);
    await persistTokenState();
  }).catch(() => {});
});
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (!change.url) return;
  queueTokenState(async () => {
    const identity = await conversationIdentity(change.url);
    if (conversationTokenState.get(tabId)?.conversationId !== identity) {
      conversationTokenState.delete(tabId);
      await persistTokenState();
    }
  }).catch(() => {});
});

// ---------- Health Heartbeat System ----------
let cachedHealthState = {
  status: "unknown",
  latencyMs: null,
  lastChecked: null,
  url: API_URLS[0],
};

async function pingServerHealth() {
  const targetUrls = getTargetUrls();
  for (const baseUrl of targetUrls) {
    const start = Date.now();
    try {
      const res = await fetch(`${baseUrl}/api/health`, {
        method: "GET",
        headers: { "X-PromptPlus-Client": "chrome-extension" },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      const latencyMs = Date.now() - start;
      if (res.ok) {
        cachedWorkingUrl = baseUrl;
        cachedHealthState = {
          status: latencyMs > 2000 ? "degraded" : "connected",
          latencyMs,
          lastChecked: Date.now(),
          url: baseUrl,
        };
        return cachedHealthState;
      }
    } catch {
      // try next
    }
  }

  cachedHealthState = {
    status: "offline",
    latencyMs: -1,
    lastChecked: Date.now(),
    url: null,
  };
  return cachedHealthState;
}

const DIRECT_PROVIDER_PROBES = {
  openai: (key) => ({
    url: "https://api.openai.com/v1/models",
    headers: { Authorization: `Bearer ${key}` },
  }),
  anthropic: (key) => ({
    url: "https://api.anthropic.com/v1/models",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
  }),
  openrouter: (key) => ({
    url: "https://openrouter.ai/api/v1/auth/key",
    headers: { Authorization: `Bearer ${key}` },
  }),
  nvidia: (key) => ({
    url: "https://integrate.api.nvidia.com/v1/models",
    headers: { Authorization: `Bearer ${key}` },
  }),
  google: (key) => ({
    url: `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`,
    headers: {},
  }),
};

function ensureHealthAlarm() {
  if (!chrome.alarms) return;
  chrome.alarms.get(HEALTH_ALARM_NAME, (existing) => {
    if (!existing) {
      chrome.alarms.create(HEALTH_ALARM_NAME, { periodInMinutes: 1 });
    }
  });
}

if (chrome.alarms) {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm?.name === HEALTH_ALARM_NAME) {
      pingServerHealth();
    }
  });
  ensureHealthAlarm();
}

pingServerHealth();
