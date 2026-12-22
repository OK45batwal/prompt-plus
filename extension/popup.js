/**
 * Prompt+ Architect AI — popup.
 * Compile a prompt with On-device or Cloud mode, review the result, then insert it.
 */
document.addEventListener("DOMContentLoaded", () => {
  const isMac = /Mac|iPod|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const ENTER_HINT = isMac ? "⌘↵" : "Ctrl+Enter";
  const PASTE_HINT = isMac ? "⌘V" : "Ctrl+V";

  // Core elements
  const input = document.getElementById("input");
  const charCount = document.getElementById("char-count");
  const tokenEstimate = document.getElementById("token-estimate");
  const enhanceBtn = document.getElementById("enhance-btn");
  const btnText = document.getElementById("btn-text");
  const btnTimer = document.getElementById("btn-timer");
  const btnKbdPill = document.getElementById("btn-kbd-pill");
  const toastMsg = document.getElementById("toast-msg");

  // Header state elements
  const headerEngineStatus = document.getElementById("header-engine-status");
  const headerAccountStatus = document.getElementById("header-account-status");
  const vaultStatusPill = document.getElementById("vault-status-pill");
  const userAvatar = document.getElementById("user-avatar");
  const userName = document.getElementById("user-name");
  const syncStatusText = document.getElementById("sync-status-text");
  const syncDot = document.getElementById("sync-dot");
  const syncLatencyBadge = document.getElementById("sync-latency-badge");
  const headerVersionPill = document.getElementById("header-version-pill");
  if (headerVersionPill) headerVersionPill.textContent = `v${chrome.runtime.getManifest().version}`;

  // Inline cloud error banner
  const cloudErrorBanner = document.getElementById("cloud-error-banner");
  const cloudErrorText = document.getElementById("cloud-error-text");
  const cloudRetryBtn = document.getElementById("cloud-retry-btn");
  const cloudSettingsBtn = document.getElementById("cloud-settings-btn");
  const cloudUseInstantBtn = document.getElementById("cloud-use-instant-btn");

  // Result view elements
  const panelResult = document.getElementById("panel-result");
  const resultBody = document.getElementById("result-body");
  const resultSourceLine = document.getElementById("result-source-line");
  const resultFallbackNote = document.getElementById("result-fallback-note");
  const reviewSwitch = document.getElementById("review-switch");
  const reviewTabDiff = document.getElementById("review-tab-diff");
  const reviewTabResult = document.getElementById("review-tab-result");
  const diffBefore = document.getElementById("diff-before");
  const diffAfter = document.getElementById("diff-after");
  const loopBadge = document.getElementById("loop-telemetry-badge");
  const copyBtn = document.getElementById("copy-btn");
  const useBtn = document.getElementById("use-btn");
  const saveCloudBtn = document.getElementById("save-cloud-btn");
  const copyBtnLabel = document.getElementById("copy-btn-label");
  const useBtnLabel = document.getElementById("use-btn-label");
  const saveCloudBtnLabel = document.getElementById("save-cloud-btn-label");
  const resultTokenDelta = document.getElementById("result-token-delta");
  const openStudioBtn = document.getElementById("open-studio-btn");
  const backToEditBtn = document.getElementById("back-to-edit-btn");

  // Input tools & mode buttons
  const pasteBtn = document.getElementById("paste-btn");
  const clearBtn = document.getElementById("clear-btn");
  const modeApi = document.getElementById("mode-api");
  const modeDevice = document.getElementById("mode-device");
  const voiceBtn = document.getElementById("voice-btn");

  // Usage card elements
  const runwayRingFg = document.getElementById("runway-ring-fg");
  const runwayRingPct = document.getElementById("runway-ring-pct");
  const activeBotPill = document.getElementById("active-bot-pill");
  const runwayStatusTag = document.getElementById("runway-status-tag");
  const runwayUsedTxt = document.getElementById("runway-used-txt");
  const runwayRemBadge = document.getElementById("runway-rem-badge");
  const runwayBurnRate = document.getElementById("runway-burn-rate");
  const runwayFill = document.getElementById("runway-fill");
  const tokenCostBadge = document.getElementById("token-cost-badge");

  // Tab Panels & Library
  const tabBtnEnhance = document.getElementById("tab-btn-enhance");
  const tabBtnLibrary = document.getElementById("tab-btn-library");
  const tabBtnContext = document.getElementById("tab-btn-context");
  const tabBtnSettings = document.getElementById("tab-btn-settings");
  const panelEnhance = document.getElementById("panel-enhance");
  const panelLibrary = document.getElementById("panel-library");
  const panelContext = document.getElementById("panel-context");
  const panelSettings = document.getElementById("panel-settings");

  const libTabTemplates = document.getElementById("lib-tab-templates");
  const libTabHistory = document.getElementById("lib-tab-history");
  const libraryTemplatesView = document.getElementById("library-templates-view");
  const libraryHistoryView = document.getElementById("library-history-view");
  const libraryGrid = document.getElementById("library-grid");
  const cloudPromptsList = document.getElementById("cloud-prompts-list");
  const libSearch = document.getElementById("lib-search");
  const contextVaultList = document.getElementById("context-vault-list");
  const historyTimelineList = document.getElementById("history-timeline-list");
  const clearHistoryBtn = document.getElementById("clear-history-btn");

  // Settings & Key Card Elements
  const settingsHealthStatus = document.getElementById("settings-health-status");
  const settingsHealthUrl = document.getElementById("settings-health-url");
  const pingHealthBtn = document.getElementById("ping-health-btn");
  const settingsAuthStatus = document.getElementById("settings-auth-status");
  const settingsUserName = document.getElementById("settings-user-name");
  const manualSyncBtn = document.getElementById("manual-sync-btn");
  const disconnectBtn = document.getElementById("disconnect-btn");
  const detectedProviderBadge = document.getElementById("detected-provider-badge");
  const providerSelect = document.getElementById("provider-select");
  const modelSelect = document.getElementById("model-select");
  const storedKeyRow = document.getElementById("stored-key-row");
  const storedKeyMasked = document.getElementById("stored-key-masked");
  const replaceKeyBtn = document.getElementById("replace-key-btn");
  const removeKeyBtn = document.getElementById("remove-key-btn");
  const testKeyBtn = document.getElementById("test-key-btn");
  const keyInputRow = document.getElementById("key-input-row");
  const customApiKeyInput = document.getElementById("custom-api-key-input");
  const saveKeyBtn = document.getElementById("save-key-btn");

  const bridgeSendAll = document.getElementById("bridge-send-all");
  const contextPickerBtn = document.getElementById("context-picker-btn");
  const contextPickerCount = document.getElementById("context-picker-count");
  const openPanelBtn = document.getElementById("open-panel-btn");

  let currentMode = "device";
  let currentTone = "human";
  let currentLibraryTab = "templates";
  let enhancedResult = "";
  let rawPromptMemory = "";
  let lastResultSource = "";
  let lastFallbackReason = "";
  let isListening = false;
  let recognitionInstance = null;
  let compileTimerInterval = null;
  let compileStartTime = 0;
  let liveTokenData = null;
  let cloudPrompts = [];
  let catalogModelsByProvider = null;
  let selectedModel = "auto";
  let savedProvider = "";
  let hasSavedKey = false;
  let hasCloudSession = false;
  let retryWithAutoPending = false;
  let activeRequestId = null;
  let draftSaveTimer = null;
  let workspaceWriteQueue = Promise.resolve();

  const wsUtils = window.PromptPlusWorkspaceState || null;
  const normalizeWs = (s) => (wsUtils ? wsUtils.normalizeState(s) : (s || {}));
  let workspaceState = wsUtils
    ? wsUtils.createEmptyState({ tone: "human" })
    : {
        version: 1,
        revision: 0,
        updatedAt: null,
        input: "",
        tone: "human",
        context: [],
        mode: "device",
        provider: null,
        model: "auto",
        result: "",
        resultRevision: null,
        resultSource: "",
        fallbackReason: "",
        pendingRequestId: null,
        handoffSource: null,
      };

  let contextRules = [
    { id: "react_tailwind", name: "Next.js 16 + Tailwind CSS v4", desc: "Production React 19 rules, responsive styling, anti-slop guidelines", active: true },
    { id: "fastapi", name: "Python FastAPI Architecture", desc: "Strict typing, Pydantic v2, and async DB patterns", active: true },
    { id: "exec_tone", name: "Executive Strategic Tone", desc: "Zero conversational fluff, bulleted takeaways & KPI focus", active: false },
    { id: "security", name: "OWASP & Input Validation", desc: "Strict input sanitization, rate limiting, and defensive bounds", active: true },
  ];
  let externalContextItems = [];

  const DEFAULT_TEMPLATES = [
    {
      id: "code-architect",
      title: "Senior Full-Stack Code Architect",
      category: "Development",
      text: "Act as a Principal Software Engineer. Review and implement a clean, type-safe, production-ready solution for: {{task}}. Include error handling, architecture notes, and unit tests.",
    },
    {
      id: "landing-copy",
      title: "High-Converting SaaS Landing Copy",
      category: "Marketing",
      text: "Act as an elite conversion copywriter. Write a high-converting hero section, value proposition, and 3 feature benefit bullets for: {{product}}.",
    },
    {
      id: "executive-brief",
      title: "C-Level Executive Strategy Memo",
      category: "Strategy",
      text: "Act as a Senior Management Consultant. Create an executive summary memo for {{initiative}}, with strategic objectives, ROI impact, and a 90-day phased roadmap.",
    },
    {
      id: "root-cause-debug",
      title: "Root Cause Bug Diagnostic Engine",
      category: "Debugging",
      text: "Act as a Lead Systems Debugger. Analyze this error/stack trace: {{error_details}}. Identify the root cause, edge conditions, and provide a minimal robust fix.",
    },
  ];

  const BOT_PROFILES = [
    { match: "chatgpt", name: "ChatGPT", maxContext: 128000, color: "#10a37f" },
    { match: "claude", name: "Claude", maxContext: 200000, color: "#d97706" },
    { match: "gemini", name: "Gemini", maxContext: 1000000, color: "#3b82f6" },
    { match: "deepseek", name: "DeepSeek", maxContext: 128000, color: "#6366f1" },
    { match: "grok", name: "Grok", maxContext: 128000, color: "#ec4899" },
    { match: "perplexity", name: "Perplexity", maxContext: 32768, color: "#20808d" },
    { match: "copilot", name: "Copilot", maxContext: 128000, color: "#0078d4" },
    { match: "meta", name: "Meta AI", maxContext: 128000, color: "#0668e1" },
  ];

  let activeBot = { name: "Universal AI", maxContext: 128000, color: "#6366f1" };

  const TONE_LABELS = { human: "Natural", code: "Technical", exec: "Executive", copy: "Marketing", deep: "Reasoning" };
  const MODE_NAMES = { device: "On-device", api: "Cloud" };
  const PROVIDER_LABELS = {
    openai: "OpenAI",
    anthropic: "Anthropic",
    google: "Google",
    openrouter: "OpenRouter",
    nvidia: "NVIDIA",
  };

  function detectProvider(key) {
    let trimmed = (key || "").trim().replace(/^bearer\s+/i, "").trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      trimmed = trimmed.slice(1, -1).trim();
    }
    if (!trimmed) return "";
    if (trimmed.startsWith("sk-ant-")) return "anthropic";
    if (trimmed.startsWith("sk-or-")) return "openrouter";
    if (trimmed.startsWith("sk-")) return "openai";
    if (trimmed.startsWith("AIza")) return "google";
    if (trimmed.startsWith("nvapi-")) return "nvidia";
    return "";
  }

  function formatK(num) {
    if (num == null) return "0";
    if (num >= 1000000) return (num / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
    if (num >= 1000) return (num / 1000).toFixed(1).replace(/\.0$/, "") + "K";
    return String(num);
  }

  function countTokens(text) {
    if (!text) return 0;
    if (window.PromptPlusTokenizer && typeof window.PromptPlusTokenizer.count === "function") {
      return window.PromptPlusTokenizer.count(text);
    }
    return Math.ceil(text.length / 3.8);
  }

  function escapeHtml(str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getContextRuleText(rule) {
    return rule.content ? rule.content : `${rule.name}: ${rule.desc}`;
  }

  function getActiveContextList() {
    const localTexts = contextRules
      .filter((r) => r.active)
      .map(getContextRuleText);
    return Array.from(new Set([...localTexts, ...externalContextItems]));
  }

  // ---------- 1. Live chat usage & tab token state ----------
  function applyLiveTokenState(data) {
    if (!data) return;
    liveTokenData = data;

    const limit = data.contextLimit || activeBot.maxContext || 128000;
    const used = data.conversationTokens || 0;
    const remaining = data.tokensRemaining != null ? data.tokensRemaining : Math.max(0, limit - used);
    const known = !!data.contextLimitKnown;
    const pct = !known ? 0 : data.percentUsed != null ? data.percentUsed : Math.min(100, (used / limit) * 100);

    if (activeBotPill) {
      activeBotPill.textContent = data.modelName || activeBot.name;
    }

    let color = "#34d399";
    let statusText = known ? "Estimated" : "Not measured";

    if (pct >= 95) {
      color = "#f87171";
      statusText = "Nearly full";
    } else if (pct >= 80) {
      color = "#f87171";
      statusText = "80% full";
    } else if (pct >= 60) {
      color = "#fbbf24";
      statusText = "Filling up";
    }

    if (runwayStatusTag) {
      runwayStatusTag.textContent = statusText;
      runwayStatusTag.style.color = color;
      runwayStatusTag.style.borderColor = color + "40";
    }

    if (runwayRingFg) {
      const circumference = 113.1;
      runwayRingFg.style.strokeDashoffset = circumference - (pct / 100) * circumference;
      runwayRingFg.style.stroke = color;
    }

    if (runwayRingPct) {
      runwayRingPct.textContent = known ? `${Math.round(pct)}%` : "—";
    }

    if (runwayFill) {
      runwayFill.style.width = `${Math.min(100, pct)}%`;
      runwayFill.style.background = color;
    }

    if (runwayRemBadge) {
      runwayRemBadge.textContent = known ? `~${formatK(remaining)} left` : "";
      runwayRemBadge.style.color = known ? color : "var(--text-dim)";
    }

    if (runwayUsedTxt) {
      runwayUsedTxt.textContent = known
        ? `~${formatK(used)} of ${formatK(limit)} used`
        : used > 0 ? `~${formatK(used)} tokens visible` : "Open a chat to measure it";
    }

    if (runwayBurnRate) {
      const PACE = { steady: "Steady pace", heavy: "Heavy usage", accelerating: "Growing faster", decelerating: "Slowing down" };
      const pace = PACE[data.burnRate] || "";
      const turns = data.turnCount ? `${data.turnCount} turns` : "";
      runwayBurnRate.textContent = [pace, turns].filter(Boolean).join(" · ") || "—";
    }
  }

  try {
    chrome.runtime?.sendMessage({ action: "getTokenState" }, (res) => {
      if (res?.data) {
        applyLiveTokenState(res.data);
      }
    });
  } catch {}

  function buildWorkspacePatch(extra = {}) {
    const resultVisible = !!(panelResult && panelResult.style.display !== "none");
    return {
      input: input ? input.value : "",
      mode: currentMode,
      tone: currentTone,
      context: getActiveContextList(),
      model: selectedModel || "auto",
      result: resultVisible ? (enhancedResult || "") : (extra.result !== undefined ? extra.result : ""),
      resultRevision: resultVisible ? (workspaceState?.resultRevision ?? workspaceState?.revision ?? null) : (extra.resultRevision !== undefined ? extra.resultRevision : null),
      resultSource: resultVisible ? (lastResultSource || "") : (extra.resultSource !== undefined ? extra.resultSource : ""),
      fallbackReason: resultVisible ? (lastFallbackReason || "") : (extra.fallbackReason !== undefined ? extra.fallbackReason : ""),
      ...extra,
    };
  }

  function persistWorkspacePatch(patch) {
    if (draftSaveTimer) {
      clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    workspaceWriteQueue = workspaceWriteQueue.then(() => new Promise((resolve) => {
      try {
        chrome.runtime?.sendMessage(
          {
            action: "updateWorkspaceState",
            baseRevision: workspaceState?.revision ?? 0,
            patch,
          },
          (res) => {
            if (chrome.runtime?.lastError) {
              resolve({ success: false });
              return;
            }
            if (res?.state) {
              workspaceState = normalizeWs(res.state);
            }
            if (res?.stale && res.state) {
              // Retry once against the latest revision so local user edits are not dropped
              chrome.runtime?.sendMessage(
                {
                  action: "updateWorkspaceState",
                  baseRevision: workspaceState.revision,
                  patch,
                },
                (retryRes) => {
                  if (!chrome.runtime?.lastError && retryRes?.state) {
                    workspaceState = normalizeWs(retryRes.state);
                  }
                  resolve(retryRes || { success: false });
                }
              );
              return;
            }
            resolve(res || { success: false });
          }
        );
      } catch {
        resolve({ success: false });
      }
    }));
    return workspaceWriteQueue;
  }

  function saveDraft({ immediate = false, extra = {} } = {}) {
    if (draftSaveTimer) {
      clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    if (immediate) {
      return persistWorkspacePatch(buildWorkspacePatch(extra));
    }
    draftSaveTimer = setTimeout(() => {
      draftSaveTimer = null;
      void persistWorkspacePatch(buildWorkspacePatch(extra));
    }, 150);
    return Promise.resolve({ success: true });
  }

  function autoFillFromActiveTab() {
    try {
      chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs?.[0];
        if (tab?.id && input && !input.value.trim()) {
          chrome.tabs.sendMessage(tab.id, { action: "getActivePrompt" }, (r) => {
            if (chrome.runtime?.lastError) return;
            if (r?.text && !input.value.trim()) {
              input.value = r.text;
              input.dispatchEvent(new Event("input"));
            }
          });
        }
      });
    } catch {}
  }

  function setButtonLoadingState(isLoading) {
    if (!enhanceBtn) return;
    if (isLoading) {
      enhanceBtn.disabled = true;
      enhanceBtn.classList.remove("is-success");
      enhanceBtn.classList.add("is-loading");
      if (btnText) btnText.textContent = "Enhancing…";
    } else {
      enhanceBtn.disabled = false;
      enhanceBtn.classList.remove("is-loading");
      if (btnTimer) btnTimer.style.display = "none";
      updateEnhanceButtonLabel();
    }
  }

  function applyWorkspaceState(rawState, { isRemoteUpdate = false } = {}) {
    if (!rawState || typeof rawState !== "object") return;
    const prevRevision = workspaceState?.resultRevision;
    const prevPending = activeRequestId;
    const state = normalizeWs(rawState);
    workspaceState = state;

    if (state.mode) {
      setMode(state.mode === "algo" ? "device" : state.mode, { persist: false });
    }
    if (state.updatedAt !== null || state.revision > 0) {
      const incomingContext = Array.isArray(state.context) ? state.context : [];
      contextRules.forEach((rule) => {
        const ruleText = getContextRuleText(rule);
        rule.active = incomingContext.includes(rule.id) || incomingContext.includes(ruleText);
      });
      externalContextItems = incomingContext.filter(
        (item) => typeof item === "string" && item.trim() && !contextRules.some((r) => r.id === item || getContextRuleText(r) === item)
      );
      updateContextPicker();
      if (panelContext && panelContext.style.display !== "none") {
        renderContextVault();
      }
    }
    if (state.tone && TONE_LABELS[state.tone]) {
      currentTone = state.tone;
      document.querySelectorAll(".tone-pill-btn, .tone-chip").forEach((c) => {
        c.classList.toggle("active", c.getAttribute("data-tone") === state.tone);
      });
    }
    if (state.model) {
      selectedModel = state.model;
      populateModelSelect();
    }
    if (input && (!isRemoteUpdate || input.value !== state.input)) {
      input.value = state.input || "";
      updateTokenMetrics();
    }
    if (state.input) {
      rawPromptMemory = state.input;
    }

    if (state.pendingRequestId) {
      activeRequestId = state.pendingRequestId;
      setButtonLoadingState(true);
    } else if (prevPending && !state.pendingRequestId) {
      activeRequestId = null;
      if (compileTimerInterval) clearInterval(compileTimerInterval);
      setButtonLoadingState(false);
    }

    if (state.result && (!isRemoteUpdate || state.result !== enhancedResult || state.resultRevision !== prevRevision)) {
      lastResultSource = state.resultSource || "";
      lastFallbackReason = state.fallbackReason || "";
      showResultView(state.result, "", lastResultSource, lastFallbackReason, { persist: false });
    } else if (!isRemoteUpdate && !state.result && !state.input?.trim()) {
      autoFillFromActiveTab();
    } else if (isRemoteUpdate && !state.pendingRequestId && !state.result && state.fallbackReason) {
      showCloudError(state.fallbackReason);
    }
  }

  function restoreDraft() {
    try {
      chrome.runtime?.sendMessage({ action: "getWorkspaceState" }, (res) => {
        if (chrome.runtime?.lastError || !res?.success || !res.state) {
          autoFillFromActiveTab();
          return;
        }
        applyWorkspaceState(res.state, { isRemoteUpdate: false });
      });
    } catch {
      autoFillFromActiveTab();
    }
  }

  try {
    chrome.runtime?.onMessage.addListener((msg) => {
      if ((msg.action === "tokenStateUpdate" || msg.action === "tokenUpdate") && (msg.data || msg.platform)) {
        applyLiveTokenState(msg.data || msg);
      } else if (msg.action === "workspaceStateChanged" && msg.state) {
        if ((msg.state.revision ?? 0) > (workspaceState?.revision ?? -1)) {
          applyWorkspaceState(msg.state, { isRemoteUpdate: true });
        }
      }
    });
  } catch {}

  // ---------- 3. Active Tab & Bot Detection ----------
  function detectActiveChatbot() {
    try {
      chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
        const url = tabs?.[0]?.url || "";
        const lower = url.toLowerCase();
        for (const p of BOT_PROFILES) {
          if (lower.includes(p.match)) {
            activeBot = p;
            break;
          }
        }
        if (activeBotPill && !liveTokenData) {
          activeBotPill.textContent = activeBot.name;
        }
        updateTokenMetrics();
      });
    } catch {}
  }
  detectActiveChatbot();

  function checkOpenAITabs() {
    try {
      chrome.tabs?.query({}, (tabs) => {
        const urls = (tabs || []).map((t) => (t.url || "").toLowerCase());
        BOT_PROFILES.forEach((p) => {
          const dot = document.getElementById(`dot-${p.match}`);
          if (dot) {
            dot.classList.toggle("is-active", urls.some((u) => u.includes(p.match)));
          }
        });
      });
    } catch {}
  }
  checkOpenAITabs();

  // ---------- 4. Typing cost ----------
  function updateTokenMetrics() {
    const raw = input ? input.value : "";
    const estTokens = countTokens(raw);
    const estCost = (estTokens / 1_000_000) * 2.50;

    if (charCount) charCount.textContent = `${raw.length} char${raw.length === 1 ? "" : "s"}`;
    if (tokenEstimate) tokenEstimate.textContent = `~${estTokens} tokens`;
    if (tokenCostBadge) {
      tokenCostBadge.textContent = estTokens === 0 ? "<$0.0001" : estCost < 0.0001 ? "<$0.0001" : `$${estCost.toFixed(4)}`;
    }
  }

  if (input) {
    input.addEventListener("input", () => {
      hideCloudError();
      updateTokenMetrics();
      saveDraft();
    });
  }

  function updateContextPicker() {
    if (!contextPickerCount) return;
    const count = getActiveContextList().length;
    contextPickerCount.textContent = count === 0 ? "none" : `${count} rule${count === 1 ? "" : "s"}`;
  }
  updateContextPicker();

  // ---------- 5. Engine Switcher ----------
  const ENGINE_LABELS = { device: "Enhance on-device", api: "Enhance with cloud" };

  function updateEnhanceButtonLabel() {
    if (btnText) btnText.textContent = ENGINE_LABELS[currentMode] || ENGINE_LABELS.device;
    if (enhanceBtn) enhanceBtn.title = `Shortcut: ${ENTER_HINT}`;
    if (btnKbdPill) {
      btnKbdPill.textContent = ENTER_HINT;
      btnKbdPill.hidden = false;
    }
    if (headerEngineStatus) {
      headerEngineStatus.textContent = MODE_NAMES[currentMode] || "On-device";
    }
  }

  function checkOnDeviceSupport() {
    const lm = globalThis.LanguageModel || globalThis.ai?.languageModel;
    if (!lm) return Promise.resolve("unavailable");
    if (typeof lm.capabilities === "function") {
      return lm.capabilities()
        .then((c) => (c?.available === "readily" ? "available" : c?.available === "after-download" ? "downloading" : "unavailable"))
        .catch(() => "unavailable");
    }
    if (typeof lm.availability === "function") {
      return lm.availability().catch(() => "unavailable");
    }
    return Promise.resolve("unavailable");
  }

  function setMode(mode, { persist = true } = {}) {
    const normalizedMode = mode === "algo" ? "device" : mode;
    currentMode = MODE_NAMES[normalizedMode] ? normalizedMode : "device";
    [[modeApi, "api"], [modeDevice, "device"]].forEach(([btn, m]) => {
      if (!btn) return;
      btn.classList.toggle("active", currentMode === m);
      btn.setAttribute("aria-pressed", String(currentMode === m));
    });
    hideCloudError();
    updateEnhanceButtonLabel();
    if (currentMode === "device" && persist) {
      void checkOnDeviceSupport().then((avail) => {
        if (currentMode !== "device") return;
        if (avail === "downloading") {
          showToast("On-device model is downloading — using local engine until ready.");
        }
      });
    }
    if (persist) saveDraft();
  }

  if (modeApi) modeApi.addEventListener("click", () => setMode("api"));
  if (modeDevice) modeDevice.addEventListener("click", () => setMode("device"));

  setMode(currentMode, { persist: false });
  restoreDraft();

  // ---------- 6. Tab Navigation ----------
  const tabs = [
    { btn: tabBtnEnhance, panel: panelEnhance },
    { btn: tabBtnLibrary, panel: panelLibrary },
    { btn: tabBtnContext, panel: panelContext },
    { btn: tabBtnSettings, panel: panelSettings },
  ];

  function switchTab(targetBtn, targetPanel) {
    tabs.forEach(({ btn, panel }) => {
      btn?.classList.remove("active");
      btn?.setAttribute("aria-selected", "false");
      if (panel) panel.style.display = "none";
    });
    if (panelResult) panelResult.style.display = "none";
    targetBtn?.classList.add("active");
    targetBtn?.setAttribute("aria-selected", "true");
    if (targetPanel) targetPanel.style.display = "flex";
    if (targetPanel === panelLibrary) renderLibrary();
    if (targetPanel === panelContext) { renderContextVault(); renderChatContext(); }
    if (targetPanel === panelSettings) renderSettings();
  }

  tabs.forEach(({ btn, panel }, i) => {
    btn?.addEventListener("click", () => switchTab(btn, panel));
    btn?.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      switchTab(next.btn, next.panel);
      next.btn?.focus();
    });
  });

  contextPickerBtn?.addEventListener("click", () => switchTab(tabBtnContext, panelContext));

  if (openPanelBtn && chrome.sidePanel?.open) {
    openPanelBtn.hidden = false;
    openPanelBtn.addEventListener("click", () => {
      if (draftSaveTimer) {
        clearTimeout(draftSaveTimer);
        draftSaveTimer = null;
      }
      chrome.runtime.sendMessage({
        action: "handoffToPanel",
        baseRevision: workspaceState?.revision ?? 0,
        source: "popup",
        patch: buildWorkspacePatch(),
      });
      chrome.sidePanel
        .open({ windowId: chrome.windows.WINDOW_ID_CURRENT })
        .catch(() => showToast("This page cannot show the side panel.", true));
    });
  }

  // Tone Pills
  document.querySelectorAll(".tone-pill-btn, .tone-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".tone-pill-btn, .tone-chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      currentTone = chip.getAttribute("data-tone") || "human";
      saveDraft();
    });
  });

  // Advanced Tools Drawer Toggle
  const advancedToggle = document.getElementById("advanced-tools-toggle");
  const advancedDrawer = document.getElementById("advanced-tools-drawer");
  const advancedArrow = document.getElementById("advanced-arrow");
  let isAdvancedOpen = false;

  function toggleAdvanced() {
    isAdvancedOpen = !isAdvancedOpen;
    if (advancedDrawer) advancedDrawer.style.display = isAdvancedOpen ? "flex" : "none";
    if (advancedArrow) advancedArrow.classList.toggle("is-open", isAdvancedOpen);
    advancedToggle?.setAttribute("aria-expanded", String(isAdvancedOpen));
  }

  advancedToggle?.addEventListener("click", toggleAdvanced);
  advancedToggle?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleAdvanced();
    }
  });

  // Action Buttons
  pasteBtn?.addEventListener("click", async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && input) {
        input.value = text;
        input.dispatchEvent(new Event("input"));
        input.focus();
      }
    } catch {
      showToast("Clipboard permission required.", true);
    }
  });

  clearBtn?.addEventListener("click", () => {
    if (input) {
      input.value = "";
      input.dispatchEvent(new Event("input"));
      input.focus();
    }
  });

  // Voice Dictation
  if (voiceBtn) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      let voiceBaseValue = "";
      recognitionInstance = new SpeechRecognition();
      recognitionInstance.continuous = false;
      recognitionInstance.interimResults = true;

      recognitionInstance.onstart = () => {
        isListening = true;
        voiceBaseValue = input ? input.value : "";
        voiceBtn.classList.add("recording");
        const span = voiceBtn.querySelector("span");
        if (span) span.textContent = "Listening...";
      };

      recognitionInstance.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map((r) => r[0].transcript)
          .join("")
          .trim();
        if (input && transcript) {
          const separator = voiceBaseValue && !/\s$/.test(voiceBaseValue) ? " " : "";
          input.value = voiceBaseValue + separator + transcript;
          input.dispatchEvent(new Event("input"));
        }
      };

      recognitionInstance.onerror = () => {
        isListening = false;
        voiceBtn.classList.remove("recording");
        const span = voiceBtn.querySelector("span");
        if (span) span.textContent = "Voice";
        showToast("Microphone error or permission denied", true);
      };

      recognitionInstance.onend = () => {
        isListening = false;
        voiceBtn.classList.remove("recording");
        const span = voiceBtn.querySelector("span");
        if (span) span.textContent = "Voice";
      };

      voiceBtn.addEventListener("click", () => {
        if (!isListening) {
          try {
            recognitionInstance.start();
          } catch {
            recognitionInstance.stop();
          }
        } else {
          recognitionInstance.stop();
        }
      });
    } else {
      voiceBtn.addEventListener("click", () => {
        showToast("Speech recognition not supported in this browser", true);
      });
    }
  }

  // Toast System
  let toastTimer = null;
  function showToast(msg, isErr = false) {
    if (!toastMsg) return;
    if (toastTimer) clearTimeout(toastTimer);
    toastMsg.textContent = msg;
    toastMsg.className = `toast-msg ${isErr ? "err" : "ok"}`;
    toastMsg.style.display = "block";
    toastTimer = setTimeout(() => {
      toastMsg.style.display = "none";
    }, 2800);
  }

  // ---------- 7. Multi-AI Launcher ----------
  function openMultiAITab(platform, promptText = null) {
    const text = promptText != null ? promptText : (enhancedResult || (input ? input.value.trim() : ""));
    const encoded = encodeURIComponent(text);
    let target = "";

    switch (platform) {
      case "chatgpt": target = `https://chatgpt.com/?q=${encoded}`; break;
      case "claude": target = `https://claude.ai/new?q=${encoded}`; break;
      case "gemini": target = `https://gemini.google.com/app?prompt=${encoded}`; break;
      case "deepseek": target = `https://chat.deepseek.com/?prompt=${encoded}`; break;
      case "grok": target = `https://grok.com/?q=${encoded}`; break;
      case "perplexity": target = `https://www.perplexity.ai/search?q=${encoded}`; break;
      case "copilot": target = `https://copilot.microsoft.com/?q=${encoded}`; break;
      case "meta": target = `https://www.meta.ai/?prompt=${encoded}`; break;
    }

    if (target) {
      chrome.tabs.create({ url: target });
    }
  }

  BOT_PROFILES.forEach((p) => {
    document.getElementById(`bridge-${p.match}`)?.addEventListener("click", () => openMultiAITab(p.match));
  });

  bridgeSendAll?.addEventListener("click", () => {
    const text = enhancedResult || (input ? input.value.trim() : "");
    if (!text) {
      showToast("Type or compile a prompt first.", true);
      return;
    }
    ["chatgpt", "claude", "gemini", "deepseek"].forEach((bot) => openMultiAITab(bot, text));
    showToast("Opened across 4 AI platforms.");
  });

  // ---------- 8. Connection Health & Web Sync ----------
  async function updateHealthDisplay() {
    try {
      chrome.runtime?.sendMessage({ action: "getHealthStatus" }, (res) => {
        const health = res?.health;
        if (!health) return;

        const isOk = health.status === "connected";
        const isDegraded = health.status === "degraded";
        const isUnknown = health.status === "unknown";

        if (syncDot) {
          syncDot.className = "sync-indicator-dot";
          if (!isOk && !isDegraded) syncDot.classList.add("offline");
        }

        if (vaultStatusPill) {
          vaultStatusPill.classList.toggle("is-connected", isOk);
          vaultStatusPill.classList.toggle("is-offline", !isOk && !isDegraded && !isUnknown);
        }

        if (syncStatusText) {
          syncStatusText.textContent = isOk ? "Connected" : isDegraded ? "Degraded" : isUnknown ? "Not checked" : "Offline";
        }

        if (syncLatencyBadge) {
          syncLatencyBadge.textContent = health.latencyMs > 0 ? `${health.latencyMs}ms` : "—";
          syncLatencyBadge.style.color = isOk ? "#94a3b8" : isDegraded ? "#fbbf24" : "#f87171";
        }

        if (settingsHealthStatus) {
          const color = isOk ? "#34d399" : isDegraded ? "#fbbf24" : isUnknown ? "#94a3b8" : "#f87171";
          const label = isOk ? `Connected (${health.latencyMs}ms)` : isDegraded ? `Degraded (${health.latencyMs}ms)` : isUnknown ? "Not checked" : "Offline";
          settingsHealthStatus.innerHTML = `<span style="width:6px; height:6px; border-radius:50%; background:${color}; display:inline-block;"></span> ${escapeHtml(label)}`;
          settingsHealthStatus.style.color = color;
        }

        if (settingsHealthUrl && health.url) {
          settingsHealthUrl.textContent = health.url.replace("https://", "").replace("http://", "");
        }
      });
    } catch {}
  }
  updateHealthDisplay();

  pingHealthBtn?.addEventListener("click", () => {
    pingHealthBtn.textContent = "...";
    chrome.runtime?.sendMessage({ action: "triggerHealthCheck" }, (res) => {
      pingHealthBtn.textContent = "Ping";
      updateHealthDisplay();
      if (res?.health?.latencyMs > 0) {
        showToast(`Server latency: ${res.health.latencyMs}ms`);
      } else {
        showToast("Server ping failed.", true);
      }
    });
  });

  function mapRecentPrompts(rawList) {
    if (!Array.isArray(rawList)) return [];
    return rawList.map((p) => ({
      id: p.id,
      title: p.title || (p.originalText ? p.originalText.slice(0, 60) : "Saved prompt"),
      text: p.enhancedText || p.text || p.originalText || "",
      original: p.originalText || "",
      category: p.category || "Cloud",
      tone: p.tone || "",
      createdAt: p.createdAt || null,
    }));
  }

  function applyAccountHeader(authData) {
    hasCloudSession = Boolean(authData?.authenticated && authData.user);
    if (hasCloudSession) {
      const shortName = authData.user.name ? authData.user.name.split(" ")[0] : "Account";
      if (userName) userName.textContent = shortName;
      if (headerAccountStatus) headerAccountStatus.textContent = shortName;
      if (userAvatar && authData.user.avatar) userAvatar.src = authData.user.avatar;
    } else {
      if (userName) userName.textContent = "Guest";
      if (headerAccountStatus) headerAccountStatus.textContent = "Guest";
    }
  }

  async function syncWithWebPlatform() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: "syncAuth" }, (authData) => {
        applyAccountHeader(authData);
        if (authData?.authenticated && Array.isArray(authData.recentPrompts)) {
          cloudPrompts = mapRecentPrompts(authData.recentPrompts);
        } else if (!authData?.authenticated) {
          cloudPrompts = [];
        }
        resolve(authData);
      });
    });
  }
  syncWithWebPlatform();

  // ---------- 9. Settings & Key Card ----------
  function isCatalogModelActive(m) {
    return Boolean(m && typeof m.id === "string" && m.id.trim() && m.active !== false && !m.retired && m.status !== "retired");
  }

  function getEffectiveProviderForModels() {
    if (providerSelect?.value && providerSelect.value !== "auto") {
      return providerSelect.value;
    }
    const typedProvider = customApiKeyInput?.value ? detectProvider(customApiKeyInput.value) : "";
    if (typedProvider) return typedProvider;
    return savedProvider || "";
  }

  function populateModelSelect() {
    if (!modelSelect) return;
    const provider = getEffectiveProviderForModels();
    const targetValue = selectedModel || "auto";

    modelSelect.innerHTML = "";
    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = "Auto (Recommended)";
    modelSelect.appendChild(autoOpt);

    const addedIds = new Set(["auto"]);
    if (catalogModelsByProvider && typeof catalogModelsByProvider === "object") {
      if (provider && Array.isArray(catalogModelsByProvider[provider])) {
        catalogModelsByProvider[provider].filter(isCatalogModelActive).forEach((m) => {
          if (addedIds.has(m.id)) return;
          addedIds.add(m.id);
          const opt = document.createElement("option");
          opt.value = m.id;
          opt.textContent = m.name || m.label || m.id;
          modelSelect.appendChild(opt);
        });
      } else {
        Object.entries(catalogModelsByProvider).forEach(([prov, list]) => {
          if (!Array.isArray(list)) return;
          list.filter(isCatalogModelActive).forEach((m) => {
            if (addedIds.has(m.id)) return;
            addedIds.add(m.id);
            const opt = document.createElement("option");
            opt.value = m.id;
            opt.textContent = `${PROVIDER_LABELS[prov] || prov} · ${m.name || m.label || m.id}`;
            modelSelect.appendChild(opt);
          });
        });
      }
    }

    if (targetValue && !addedIds.has(targetValue)) {
      const customOpt = document.createElement("option");
      customOpt.value = targetValue;
      customOpt.textContent = targetValue;
      modelSelect.appendChild(customOpt);
    }

    modelSelect.value = targetValue;
  }

  function loadCatalogModels() {
    try {
      chrome.runtime.sendMessage({ action: "getCatalogModels" }, (res) => {
        if (chrome.runtime?.lastError) return;
        if (res?.modelsByProvider && typeof res.modelsByProvider === "object") {
          catalogModelsByProvider = res.modelsByProvider;
          populateModelSelect();
        }
      });
    } catch {}
  }

  function renderKeyCardMeta(meta) {
    const hasKey = !!(meta?.hasKey || meta?.maskedKey);
    hasSavedKey = hasKey;
    const provider = meta?.provider || "";
    savedProvider = provider || "";
    if (meta?.model) {
      selectedModel = meta.model;
    }

    if (providerSelect) {
      providerSelect.value = provider && PROVIDER_LABELS[provider] ? provider : "auto";
    }

    populateModelSelect();

    if (detectedProviderBadge) {
      detectedProviderBadge.textContent = provider
        ? (PROVIDER_LABELS[provider] || provider)
        : hasKey ? "Custom key" : "No key";
    }

    if (storedKeyRow && keyInputRow) {
      if (hasKey) {
        storedKeyRow.style.display = "flex";
        keyInputRow.style.display = "none";
        if (storedKeyMasked) {
          storedKeyMasked.textContent = meta.maskedKey || (meta.last4 ? `••••${meta.last4}` : "••••");
        }
      } else {
        storedKeyRow.style.display = "none";
        keyInputRow.style.display = "flex";
      }
    }
  }

  loadCatalogModels();
  try {
    chrome.runtime.sendMessage({ action: "getApiKeyMeta" }, (meta) => {
      if (!chrome.runtime?.lastError && meta) {
        renderKeyCardMeta(meta);
      }
    });
  } catch {}

  function renderSettings() {
    updateHealthDisplay();
    loadCatalogModels();
    chrome.storage.local.get("pp_web_session", (data) => {
      const authData = data?.pp_web_session;
      applyAccountHeader(authData);
      if (authData?.authenticated && authData.user) {
        if (settingsAuthStatus) {
          settingsAuthStatus.textContent = "Connected";
          settingsAuthStatus.style.color = "#34d399";
        }
        if (settingsUserName) settingsUserName.textContent = authData.user.name || authData.user.email || "Signed in";
        if (disconnectBtn) disconnectBtn.disabled = false;
      } else {
        if (settingsAuthStatus) {
          settingsAuthStatus.textContent = "Not connected";
          settingsAuthStatus.style.color = "var(--text-muted)";
        }
        if (settingsUserName) settingsUserName.textContent = "—";
        if (disconnectBtn) disconnectBtn.disabled = true;
      }
    });

    chrome.runtime.sendMessage({ action: "getApiKeyMeta" }, (meta) => {
      if (chrome.runtime?.lastError) {
        renderKeyCardMeta(null);
        return;
      }
      renderKeyCardMeta(meta);
    });
  }

  manualSyncBtn?.addEventListener("click", async () => {
    manualSyncBtn.textContent = "Syncing…";
    await syncWithWebPlatform();
    renderSettings();
    manualSyncBtn.textContent = "Synced";
    setTimeout(() => { manualSyncBtn.textContent = "Sync"; }, 1800);
  });

  disconnectBtn?.addEventListener("click", () => {
    disconnectBtn.disabled = true;
    chrome.runtime.sendMessage({ action: "disconnectAuth" }, () => {
      chrome.storage.local.remove("pp_web_session", () => {
        cloudPrompts = [];
        applyAccountHeader(null);
        renderSettings();
        showToast("Disconnected from Prompt+ account.");
      });
    });
  });

  customApiKeyInput?.addEventListener("input", () => {
    const detected = detectProvider(customApiKeyInput.value);
    if (detectedProviderBadge) {
      detectedProviderBadge.textContent = detected
        ? `Detected: ${PROVIDER_LABELS[detected] || detected}`
        : providerSelect?.value && providerSelect.value !== "auto"
          ? PROVIDER_LABELS[providerSelect.value] || providerSelect.value
          : "No key";
    }
    if (detected && providerSelect && providerSelect.value === "auto") {
      populateModelSelect();
    }
  });

  providerSelect?.addEventListener("change", () => {
    const chosen = providerSelect.value || "auto";
    savedProvider = chosen !== "auto" ? chosen : "";
    populateModelSelect();
    chrome.runtime.sendMessage(
      { action: "saveApiKey", provider: chosen, model: selectedModel || "auto", keepExistingKey: true },
      (res) => {
        if (res?.provider) {
          savedProvider = res.provider;
          populateModelSelect();
        }
        if (detectedProviderBadge) {
          if (chosen !== "auto") {
            detectedProviderBadge.textContent = PROVIDER_LABELS[chosen] || chosen;
          } else {
            const resolved = res?.provider || (customApiKeyInput?.value ? detectProvider(customApiKeyInput.value) : "");
            detectedProviderBadge.textContent = resolved
              ? `Detected: ${PROVIDER_LABELS[resolved] || resolved}`
              : storedKeyRow?.style.display === "flex"
                ? "Custom key"
                : "No key";
          }
        }
      }
    );
  });

  modelSelect?.addEventListener("change", () => {
    selectedModel = modelSelect.value || "auto";
    chrome.runtime.sendMessage({ action: "saveSettings", model: selectedModel });
    saveDraft({ immediate: true, extra: { model: selectedModel } });
  });

  replaceKeyBtn?.addEventListener("click", () => {
    if (storedKeyRow) storedKeyRow.style.display = "none";
    if (keyInputRow) keyInputRow.style.display = "flex";
    if (customApiKeyInput) {
      customApiKeyInput.value = "";
      customApiKeyInput.focus();
    }
  });

  removeKeyBtn?.addEventListener("click", () => {
    chrome.runtime.sendMessage({ action: "removeApiKey" }, (res) => {
      if (chrome.runtime?.lastError || !res?.success) {
        chrome.runtime.sendMessage({ action: "saveApiKey", apiKey: "", provider: "" }, () => {
          renderSettings();
          showToast("API key removed.");
        });
        return;
      }
      renderSettings();
      showToast("API key removed.");
    });
  });

  testKeyBtn?.addEventListener("click", () => {
    testKeyBtn.disabled = true;
    testKeyBtn.textContent = "Testing…";
    chrome.runtime.sendMessage({ action: "testApiKey", provider: providerSelect?.value !== "auto" ? providerSelect?.value : undefined }, (res) => {
      testKeyBtn.disabled = false;
      testKeyBtn.textContent = "Test";
      if (chrome.runtime?.lastError || !res) {
        showToast("Key test unavailable in this build.", true);
        return;
      }
      if (res.success) {
        showToast(res.message || `Key verified (${res.provider || "provider"}).`);
      } else {
        showToast(res.error || "Key test failed.", true);
      }
    });
  });

  saveKeyBtn?.addEventListener("click", () => {
    const rawKey = customApiKeyInput ? customApiKeyInput.value.trim() : "";
    if (!rawKey) {
      showToast("Enter an API key first.", true);
      return;
    }
    const chosenProvider = providerSelect?.value && providerSelect.value !== "auto"
      ? providerSelect.value
      : detectProvider(rawKey);
    if (!chosenProvider) {
      showToast("Could not detect provider from this key. Select a provider above.", true);
      providerSelect?.focus();
      return;
    }
    const chosenModel = modelSelect?.value || selectedModel || "auto";
    chrome.runtime.sendMessage({ action: "saveApiKey", apiKey: rawKey, provider: chosenProvider, model: chosenModel }, (r) => {
      if (r?.success) {
        if (customApiKeyInput) customApiKeyInput.value = "";
        renderSettings();
        showToast("API key saved to local extension storage.");
      } else {
        showToast(r?.error || "Could not save API key.", true);
      }
    });
  });

  // ---------- 10. Library (Templates & History) ----------
  function setLibraryTab(tab) {
    currentLibraryTab = tab === "history" ? "history" : "templates";
    const isHistory = currentLibraryTab === "history";
    if (libTabTemplates) {
      libTabTemplates.classList.toggle("active", !isHistory);
      libTabTemplates.setAttribute("aria-pressed", String(!isHistory));
    }
    if (libTabHistory) {
      libTabHistory.classList.toggle("active", isHistory);
      libTabHistory.setAttribute("aria-pressed", String(isHistory));
    }
    if (libraryTemplatesView) libraryTemplatesView.style.display = isHistory ? "none" : "block";
    if (libraryHistoryView) libraryHistoryView.style.display = isHistory ? "flex" : "none";
    if (libSearch) {
      libSearch.placeholder = isHistory ? "Search history & cloud prompts…" : "Search templates…";
    }
    renderLibrary();
  }

  libTabTemplates?.addEventListener("click", () => setLibraryTab("templates"));
  libTabHistory?.addEventListener("click", () => setLibraryTab("history"));

  function saveToHistory(orig, enhanced, tone) {
    chrome.storage.local.get("pp_prompt_history", (data) => {
      let list = data?.pp_prompt_history || [];
      const item = {
        id: "hist-" + Date.now(),
        original: orig,
        enhanced,
        tone,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      list = [item, ...list].slice(0, 20);
      chrome.storage.local.set({ pp_prompt_history: list });
    });
  }

  function renderHistory(filter = "") {
    if (!historyTimelineList) return;
    chrome.storage.local.get("pp_prompt_history", (data) => {
      const list = (data?.pp_prompt_history || []).filter(
        (item) => !filter || (item.original || "").toLowerCase().includes(filter) || (item.enhanced || "").toLowerCase().includes(filter)
      );
      if (list.length === 0) {
        historyTimelineList.innerHTML = `<div class="library-empty-state">${filter ? "No local history matches your search." : "No local compilations yet."}</div>`;
        return;
      }

      historyTimelineList.innerHTML = list.map((item) => {
        const orig = item.original || "";
        const preview = orig.length > 160 ? orig.slice(0, 160) + "…" : orig;
        return `
        <div class="history-item">
          <div class="history-item-main">
            <div class="history-item-title">${escapeHtml(preview)}</div>
            <div class="history-item-meta">${escapeHtml(item.timestamp)} · ${escapeHtml(TONE_LABELS[item.tone] || item.tone || "")}</div>
          </div>
          <button type="button" class="load-hist-btn" data-id="${escapeHtml(item.id)}">Load</button>
        </div>
      `;
      }).join("");

      historyTimelineList.querySelectorAll(".load-hist-btn").forEach((b) => {
        b.addEventListener("click", () => {
          const id = b.getAttribute("data-id");
          const target = list.find((x) => x.id === id);
          if (target && input) {
            if (target.tone && TONE_LABELS[target.tone]) {
              currentTone = target.tone;
              document.querySelectorAll(".tone-pill-btn, .tone-chip").forEach((c) => {
                c.classList.toggle("active", c.getAttribute("data-tone") === target.tone);
              });
            }
            input.value = target.original;
            input.dispatchEvent(new Event("input"));
            switchTab(tabBtnEnhance, panelEnhance);
            showToast("Loaded from history.");
          }
        });
      });
    });
  }

  clearHistoryBtn?.addEventListener("click", () => {
    chrome.storage.local.set({ pp_prompt_history: [] }, () => {
      renderHistory((libSearch?.value || "").toLowerCase().trim());
      showToast("History cleared.");
    });
  });

  function renderCloudPrompts(filter = "") {
    if (!cloudPromptsList) return;
    const renderItems = (items) => {
      const filtered = items.filter(
        (p) => !filter || (p.title || "").toLowerCase().includes(filter) || (p.text || "").toLowerCase().includes(filter)
      );
      if (filtered.length === 0) {
        cloudPromptsList.innerHTML = `<div class="library-empty-state">${filter ? "No cloud prompts match your search." : "No cloud prompts yet. Sign in and save a prompt to see it here."}</div>`;
        return;
      }
      cloudPromptsList.innerHTML = filtered.map((p) => `
        <div class="library-card" data-id="${escapeHtml(p.id)}">
          <div class="library-card-header">
            <span class="library-card-title">${escapeHtml(p.title)}</span>
            <span class="library-card-category">${escapeHtml(p.category || "Cloud")}</span>
          </div>
          <div class="library-card-desc">${escapeHtml(p.text)}</div>
          <div class="library-card-footer">
            <button type="button" class="use-blueprint-btn" data-text="${escapeHtml(p.text)}">Insert</button>
          </div>
        </div>
      `).join("");

      cloudPromptsList.querySelectorAll(".use-blueprint-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          const text = e.currentTarget.getAttribute("data-text");
          if (text && input) {
            input.value = text;
            input.dispatchEvent(new Event("input"));
            switchTab(tabBtnEnhance, panelEnhance);
            input.focus();
          }
        });
      });
    };

    if (cloudPrompts.length > 0) {
      renderItems(cloudPrompts);
    } else {
      chrome.storage.local.get("pp_web_session", (data) => {
        const cached = mapRecentPrompts(data?.pp_web_session?.recentPrompts);
        if (cached.length > 0) cloudPrompts = cached;
        renderItems(cloudPrompts);
      });
    }
  }

  function renderLibrary() {
    const filter = (libSearch?.value || "").toLowerCase().trim();
    if (currentLibraryTab === "history") {
      renderCloudPrompts(filter);
      renderHistory(filter);
      return;
    }

    if (!libraryGrid) return;
    const filtered = DEFAULT_TEMPLATES.filter(
      (t) => !filter || (t.title || "").toLowerCase().includes(filter) || (t.text || "").toLowerCase().includes(filter)
    );

    if (filtered.length === 0) {
      libraryGrid.innerHTML = `<div class="library-empty-state">No templates match your search.</div>`;
      return;
    }

    libraryGrid.innerHTML = filtered.map((tpl) => `
      <div class="library-card" data-id="${escapeHtml(tpl.id)}">
        <div class="library-card-header">
          <span class="library-card-title">${escapeHtml(tpl.title)}</span>
          <span class="library-card-category">${escapeHtml(tpl.category || "General")}</span>
        </div>
        <div class="library-card-desc">${escapeHtml(tpl.text)}</div>
        <div class="library-card-footer">
          <button type="button" class="use-blueprint-btn" data-text="${escapeHtml(tpl.text)}">Insert</button>
        </div>
      </div>
    `).join("");

    libraryGrid.querySelectorAll(".use-blueprint-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const text = e.currentTarget.getAttribute("data-text");
        if (text && input) {
          input.value = text;
          input.dispatchEvent(new Event("input"));
          switchTab(tabBtnEnhance, panelEnhance);
          input.focus();
        }
      });
    });
  }

  libSearch?.addEventListener("input", renderLibrary);

  // ---------- 11. Context Tab (Single Card: Chat Handoff + Rules) ----------
  const CONTEXT_KEY = "pp_chat_context_v1";
  const chatContextThis = document.getElementById("chat-context-this");
  const chatContextSaved = document.getElementById("chat-context-saved");
  const chatContextSaveBtn = document.getElementById("chat-context-save-btn");
  const chatContextInsertBtn = document.getElementById("chat-context-insert-btn");
  const chatContextClearBtn = document.getElementById("chat-context-clear-btn");

  function askActiveTab(message, done) {
    try {
      chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
        const tabId = tabs?.[0]?.id;
        if (tabId == null) { done(null); return; }
        chrome.tabs.sendMessage(tabId, message, (r) => done(chrome.runtime?.lastError ? null : r || null));
      });
    } catch { done(null); }
  }

  function renderChatContext() {
    if (!chatContextThis) return;
    chatContextThis.textContent = "Checking…";
    chatContextSaveBtn.disabled = true;
    chrome.storage.local.get(CONTEXT_KEY, (data) => {
      const saved = data?.[CONTEXT_KEY];
      const count = saved?.turns?.length || 0;
      chatContextSaved.textContent = saved ? `${saved.platformName} · ${count} message${count === 1 ? "" : "s"}` : "Nothing yet";
      chatContextSaved.title = saved ? new Date(saved.savedAt).toLocaleString() : "";
      chatContextInsertBtn.disabled = !saved;
      chatContextClearBtn.disabled = !saved;
    });
    askActiveTab({ action: "getChatContext" }, (r) => {
      if (!r?.success) {
        chatContextThis.textContent = "No chat box here";
        return;
      }
      const turns = r.visibleTurns || 0;
      chatContextThis.textContent = turns ? `${r.platformName} · ${turns} visible` : `${r.platformName} · no messages`;
      chatContextSaveBtn.disabled = turns === 0;
    });
  }

  chatContextSaveBtn?.addEventListener("click", () => {
    askActiveTab({ action: "saveChatContext" }, (r) => {
      if (!r?.success) { showToast(r?.error || "Could not read this tab.", true); return; }
      showToast(`Saved ${r.turnCount} message${r.turnCount === 1 ? "" : "s"} from ${r.platformName}`);
      renderChatContext();
    });
  });

  chatContextInsertBtn?.addEventListener("click", () => {
    askActiveTab({ action: "insertSavedContext" }, (r) => {
      if (!r?.success) { showToast(r?.error || "Nothing to insert here.", true); return; }
      showToast(`Inserted ${r.turnCount} message${r.turnCount === 1 ? "" : "s"} — review it in the page`);
      setTimeout(() => { try { window.close(); } catch {} }, 700);
    });
  });

  chatContextClearBtn?.addEventListener("click", () => {
    chrome.storage.local.remove(CONTEXT_KEY, () => renderChatContext());
  });

  function renderContextVault() {
    if (!contextVaultList) return;
    contextVaultList.innerHTML = contextRules.map((rule) => `
      <div class="context-rule-card ${rule.active ? "active" : ""}" data-id="${escapeHtml(rule.id)}">
        <div class="context-rule-head">
          <strong class="context-rule-name">${escapeHtml(rule.name)}</strong>
          <input type="checkbox" class="rule-toggle" ${rule.active ? "checked" : ""} data-id="${escapeHtml(rule.id)}" aria-label="${escapeHtml(rule.name)}" />
        </div>
        <div class="context-rule-desc">${escapeHtml(rule.desc)}</div>
      </div>
    `).join("");

    contextVaultList.querySelectorAll(".rule-toggle").forEach((chk) => {
      chk.addEventListener("change", (e) => {
        const id = e.target.getAttribute("data-id");
        const r = contextRules.find((x) => x.id === id);
        if (r) r.active = e.target.checked;
        renderContextVault();
        updateContextPicker();
        saveDraft();
      });
    });
  }

  // ---------- 12. Local Prompt Synthesizer ----------
  function synthesizeLocalPrompt(text) {
    return globalThis.PromptPlusSynthesis.synthesizeLocalPrompt(text, {
      tone: currentTone,
      context: getActiveContextList(),
    });
  }

  function showCloudError(message, { retired = false, needsSetup = false } = {}) {
    retryWithAutoPending = Boolean(retired);
    if (cloudRetryBtn) {
      cloudRetryBtn.textContent = retryWithAutoPending ? "Retry with Auto" : "Retry";
    }
    if (cloudSettingsBtn) {
      cloudSettingsBtn.hidden = !(
        needsSetup || /settings|api key|provider|sign in/i.test(String(message || ""))
      );
    }
    if (cloudErrorText) {
      if (retired) {
        cloudErrorText.textContent = "This model was retired. Retry with Auto or use On-device.";
      } else if (needsSetup) {
        cloudErrorText.textContent = "No API key or Prompt+ session configured. Open Settings to add a key or sign in, or use On-device.";
      } else {
        cloudErrorText.textContent = message || "Cloud enhancement failed.";
      }
    }
    if (cloudErrorBanner) cloudErrorBanner.classList.add("is-visible");
  }

  function hideCloudError() {
    retryWithAutoPending = false;
    if (cloudRetryBtn) cloudRetryBtn.textContent = "Retry";
    if (cloudSettingsBtn) cloudSettingsBtn.hidden = true;
    if (cloudErrorBanner) cloudErrorBanner.classList.remove("is-visible");
  }

  cloudSettingsBtn?.addEventListener("click", () => {
    hideCloudError();
    switchTab(tabBtnSettings, panelSettings);
  });

  cloudRetryBtn?.addEventListener("click", async () => {
    const shouldResetAuto = retryWithAutoPending;
    hideCloudError();
    if (shouldResetAuto) {
      selectedModel = "auto";
      if (modelSelect) modelSelect.value = "auto";
      chrome.runtime.sendMessage({ action: "saveSettings", model: "auto" });
      await saveDraft({ immediate: true, extra: { model: "auto" } });
    }
    triggerCompilation();
  });

  cloudUseInstantBtn?.addEventListener("click", () => {
    hideCloudError();
    const rawText = input ? input.value.trim() : rawPromptMemory;
    if (!rawText) return;
    rawPromptMemory = rawText;
    const localResult = synthesizeLocalPrompt(rawText);
    saveToHistory(rawText, localResult, currentTone);
    showResultView(localResult, "0ms", "On-device · Local Engine", "");
    showToast("On-device · Local Engine");
  });

  function sendEnhanceMessage(payload, timeoutMs = 15000) {
    return new Promise((resolve) => {
      try {
        const timer = setTimeout(() => resolve({ success: false, error: "Request timed out." }), timeoutMs);
        chrome.runtime.sendMessage(payload, (r) => {
          clearTimeout(timer);
          if (chrome.runtime?.lastError) {
            resolve({ success: false, error: chrome.runtime.lastError.message || "Extension error." });
            return;
          }
          resolve(r);
        });
      } catch (err) {
        resolve({ success: false, error: err?.message || "Enhancement failed." });
      }
    });
  }

  // ---------- 13. Enhance Action Trigger ----------
  async function triggerCompilation() {
    const rawText = input ? input.value.trim() : "";
    if (!rawText) {
      showToast("Please type a prompt idea first.", true);
      if (input) input.focus();
      return;
    }

    hideCloudError();
    rawPromptMemory = rawText;

    if (enhanceBtn) {
      enhanceBtn.disabled = true;
      enhanceBtn.classList.remove("is-success");
      enhanceBtn.classList.add("is-loading");
    }
    if (btnText) btnText.textContent = "Enhancing…";
    if (btnTimer) {
      btnTimer.style.display = "inline";
      btnTimer.textContent = "(0.0s)";
      compileStartTime = Date.now();
      compileTimerInterval = setInterval(() => {
        const sec = ((Date.now() - compileStartTime) / 1000).toFixed(1);
        btnTimer.textContent = `(${sec}s)`;
      }, 100);
    }

    const finishButton = (success) => {
      if (compileTimerInterval) clearInterval(compileTimerInterval);
      if (btnTimer) btnTimer.style.display = "none";
      if (!enhanceBtn) return;
      enhanceBtn.disabled = false;
      enhanceBtn.classList.remove("is-loading");
      if (success) {
        enhanceBtn.classList.add("is-success");
        if (btnText) btnText.textContent = "Enhanced";
        setTimeout(() => {
          enhanceBtn.classList.remove("is-success");
          updateEnhanceButtonLabel();
        }, 1600);
      } else {
        updateEnhanceButtonLabel();
      }
    };

    let finalResult = "";
    let resultSource = "On-device · Local Engine";
    let fallbackReason = "";

    const canAccept = (draftRevision, requestId) => {
      if (wsUtils && typeof wsUtils.canAcceptResult === "function") {
        return wsUtils.canAcceptResult(workspaceState, draftRevision, requestId);
      }
      return workspaceState?.revision === draftRevision && (!workspaceState?.pendingRequestId || workspaceState.pendingRequestId === requestId);
    };

    // Mode 1: On-device — Chrome Gemini Nano when available, seamless local deterministic engine otherwise (Brave / Chrome without flags)
    if (currentMode === "device") {
      try {
        const lm = globalThis.LanguageModel || globalThis.ai?.languageModel;
        if (lm) {
          let avail = "unavailable";
          if (typeof lm.capabilities === "function") {
            const c = await lm.capabilities();
            avail = c?.available === "readily" ? "available" : c?.available === "after-download" ? "downloading" : "unavailable";
          } else if (typeof lm.availability === "function") {
            avail = await lm.availability();
          }
          if (avail === "available" || avail === "readily") {
            const activeContext = getActiveContextList();
            const toneLabel = TONE_LABELS[currentTone] || currentTone || "Natural";
            const contextSection = activeContext.length
              ? `\n\n[ACTIVE CONTEXT RULES]\n${activeContext.map((r) => `- ${r}`).join("\n")}`
              : "";
            const systemPrompt = "You are Gemini Nano Prompt Architect — Google's on-device AI prompt optimization engine. Transform the raw prompt into a clean, cohesive, production-grade Master Prompt in natural prose. Do NOT format as a point-wise list or code-like tags. Output ONLY the finalized prompt without conversational chatter or markdown fences. Seamlessly include expert role, clear objective, context, guardrails, and output format.";
            const userPrompt = `[TARGET TONE]\n${toneLabel}${contextSection}\n\n[RAW PROMPT TO OPTIMIZE]\n"""\n${rawText}\n"""\n\nCompile the clean, cohesive prompt now:`;
            let session = null;
            try {
              session = await lm.create({ systemPrompt, temperature: 0.1, topK: 1 });
              finalResult = await session.prompt(userPrompt);
            } catch {
              if (session) {
                try { session.destroy(); } catch {}
                session = null;
              }
              try {
                session = await lm.create({ temperature: 0.1, topK: 1 });
                finalResult = await session.prompt(`${systemPrompt}\n\n${userPrompt}`);
              } finally {
                if (session) {
                  try { session.destroy(); } catch {}
                  session = null;
                }
              }
            } finally {
              if (session) {
                try { session.destroy(); } catch {}
                session = null;
              }
            }
            if (finalResult && finalResult.trim().length > 20) {
              resultSource = "On-device · Gemini Nano";
            } else {
              finalResult = "";
            }
          }
        }
      } catch {}

      if (!finalResult) {
        finalResult = synthesizeLocalPrompt(rawText);
        resultSource = "On-device · Local Engine";
      }
    }

    // Mode 2: Cloud — sends activeContext and selected model, shows inline error with Retry / Retry with Auto / Use On-device on failure
    else if (currentMode === "api") {
      const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      activeRequestId = requestId;
      await persistWorkspacePatch(
        buildWorkspacePatch({
          input: rawText,
          mode: "api",
          tone: currentTone,
          context: getActiveContextList(),
          model: selectedModel || "auto",
          result: "",
          resultRevision: null,
          pendingRequestId: requestId,
        })
      );
      const draftRevision = workspaceState?.revision ?? 0;

      const enhancePayload = {
        action: "enhancePrompt",
        text: rawText,
        mode: "api",
        tone: currentTone,
        activeContext: getActiveContextList(),
        requestId,
        draftRevision,
      };
      if (selectedModel && selectedModel !== "auto") {
        enhancePayload.model = selectedModel;
      }

      const res = await sendEnhanceMessage(enhancePayload, 30000);

      if (!canAccept(draftRevision, requestId)) {
        finishButton(false);
        return;
      }
      activeRequestId = null;

      if (res?.success && res.data?.enhanced) {
        finalResult = res.data.enhanced;
        if (res.data.source === "engine") {
          resultSource = "Deterministic engine";
        } else if (res.data.source === "local-template") {
          resultSource = "Local template (offline)";
        } else {
          const modelDisplay = res.data.modelLabel || res.data.model;
          const provider = res.data.provider ? ` (${res.data.provider})` : "";
          resultSource = modelDisplay ? `Cloud · ${modelDisplay}` : `Cloud model${provider}`;
        }
        if (res.data.fallback) {
          fallbackReason = res.data.fallbackReason || "Cloud model unavailable; server returned fallback.";
        }
      } else {
        if (workspaceState?.pendingRequestId === requestId) {
          await persistWorkspacePatch({ pendingRequestId: null });
        }
        finishButton(false);
        const isRetiredModel =
          res?.errorCode === "model_retired" ||
          (res?.status === 404 && /retire|deprecat|not found|unavailable/i.test(res?.error || "")) ||
          /model.*retired/i.test(res?.error || "");
        const needsSetup =
          !isRetiredModel &&
          ((!hasSavedKey && !hasCloudSession) ||
            /no api key|not configured|sign in|log in/i.test(res?.error || ""));
        showCloudError(
          res?.error || "Cloud enhancement failed. Check your connection or API key.",
          { retired: isRetiredModel, needsSetup }
        );
        return;
      }
    }

    const elapsedMs = Date.now() - compileStartTime;
    finishButton(true);

    saveToHistory(rawText, finalResult, currentTone);
    showResultView(finalResult, `${Math.max(0, elapsedMs)}ms`, resultSource, fallbackReason, { persist: true });
    showToast(resultSource);
  }

  if (enhanceBtn) {
    enhanceBtn.addEventListener("click", triggerCompilation);
  }

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      if (enhanceBtn?.disabled || activeRequestId) return;
      triggerCompilation();
    } else if (e.key === "Escape" && panelResult && panelResult.style.display !== "none") {
      showEditView();
    }
  });

  // ---------- 14. Result View Management ----------
  function setReviewMode(mode) {
    if (!panelResult) return;
    const showingDiff = mode !== "result";
    panelResult.classList.toggle("mode-diff", showingDiff);
    panelResult.classList.toggle("mode-result", !showingDiff);
    [reviewTabDiff, reviewTabResult].forEach((tab) => {
      if (!tab) return;
      const active = tab === (showingDiff ? reviewTabDiff : reviewTabResult);
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-pressed", String(active));
    });
  }

  reviewTabDiff?.addEventListener("click", () => setReviewMode("diff"));
  reviewTabResult?.addEventListener("click", () => setReviewMode("result"));

  function showResultView(text, latency, source, fallbackReason = "", { persist = true } = {}) {
    enhancedResult = text;
    lastResultSource = source || "";
    lastFallbackReason = fallbackReason || "";
    if (panelEnhance) panelEnhance.style.display = "none";
    if (panelResult) {
      panelResult.style.display = "flex";
      if (resultBody) {
        resultBody.textContent = text;
        resultBody.classList.remove("flash-in");
        void resultBody.offsetWidth;
        resultBody.classList.add("flash-in");
      }
      if (reviewSwitch && diffBefore && diffAfter && window.PromptPlusDiff) {
        const review = window.PromptPlusDiff.highlight(rawPromptMemory, text);
        diffBefore.innerHTML = review.before;
        diffAfter.innerHTML = review.after;
        reviewSwitch.hidden = !review.changed;
        setReviewMode(review.changed ? "diff" : "result");
      }
      if (loopBadge) loopBadge.textContent = [source, latency].filter(Boolean).join(" · ");
      if (resultSourceLine) {
        resultSourceLine.textContent = source ? `Source: ${source}` : "";
      }
      if (resultFallbackNote) {
        if (fallbackReason) {
          resultFallbackNote.textContent = `Fallback: ${fallbackReason}`;
          resultFallbackNote.hidden = false;
        } else {
          resultFallbackNote.textContent = "";
          resultFallbackNote.hidden = true;
        }
      }
      if (resultTokenDelta) {
        const before = countTokens(rawPromptMemory);
        const after = countTokens(text);
        resultTokenDelta.textContent = before > 0
          ? `${before} → ${after} tokens (${after - before >= 0 ? "+" : ""}${after - before})`
          : `${after} tokens`;
      }
    }
    if (persist) {
      saveDraft({
        immediate: true,
        extra: {
          result: text,
          resultRevision: workspaceState?.revision ?? 0,
          resultSource: lastResultSource,
          fallbackReason: lastFallbackReason,
          pendingRequestId: null,
        },
      });
    }
  }

  function showEditView() {
    if (panelResult) panelResult.style.display = "none";
    if (panelEnhance) panelEnhance.style.display = "flex";
    if (input) input.focus();
    saveDraft();
  }

  backToEditBtn?.addEventListener("click", showEditView);

  const setCopyLabel = (s) => { if (copyBtnLabel) copyBtnLabel.textContent = s; };
  const setUseLabel = (s) => { if (useBtnLabel) useBtnLabel.textContent = s; };
  const setSaveLabel = (s) => { if (saveCloudBtnLabel) saveCloudBtnLabel.textContent = s; };

  async function copyResultToClipboard() {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(enhancedResult);
      return true;
    } catch {
      showToast("Clipboard unavailable. Select and copy the result manually.", true);
      return false;
    }
  }

  copyBtn?.addEventListener("click", async () => {
    if (!enhancedResult) return;
    if (!(await copyResultToClipboard())) return;
    setCopyLabel("Copied");
    setTimeout(() => setCopyLabel("Copy"), 2000);
  });

  useBtn?.addEventListener("click", () => {
    if (!enhancedResult) return;
    chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];
      if (!tab?.id) {
        void copyResultToClipboard();
        return;
      }
      chrome.tabs.sendMessage(tab.id, { action: "injectEnhanced", enhanced: enhancedResult, source: lastResultSource }, async (r) => {
        if (chrome.runtime?.lastError || !r?.success) {
          if (!(await copyResultToClipboard())) return;
          setUseLabel("Copied to Clipboard");
          showToast(`Copied. Paste it into the chat (${PASTE_HINT}).`);
          setTimeout(() => setUseLabel("Apply"), 2500);
        } else {
          setUseLabel(r.pendingReview ? "Review in chat" : "Inserted");
          showToast(r.pendingReview ? "Review the changes in your chat before accepting." : "Inserted into the active chat.");
          setTimeout(() => setUseLabel("Apply"), 2000);
        }
      });
    });
  });

  saveCloudBtn?.addEventListener("click", () => {
    if (!enhancedResult) return;
    setSaveLabel("Saving…");
    chrome.runtime.sendMessage(
      {
        action: "saveToCloudPrompt",
        originalText: rawPromptMemory || enhancedResult.slice(0, 100),
        enhancedText: enhancedResult,
        category: `Extension v${chrome.runtime.getManifest().version}`,
        tone: currentTone,
      },
      (r) => {
        if (r?.success) {
          setSaveLabel("Saved");
          showToast("Saved to your Prompt+ library.");
        } else {
          setSaveLabel("Save to library");
          showToast(r?.error || "Sign in to Prompt+ to save to your library.", true);
        }
        setTimeout(() => setSaveLabel("Save to library"), 2500);
      }
    );
  });

  function openStudio() {
    chrome.runtime.sendMessage({
      action: "openInWebStudio",
      prompt: rawPromptMemory || enhancedResult,
      tone: currentTone,
    });
  }

  openStudioBtn?.addEventListener("click", openStudio);
});
