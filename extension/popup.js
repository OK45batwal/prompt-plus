/**
 * Prompt+ Architect AI — popup.
 * Compile a prompt with Instant, On-device, or Cloud mode, review the result, then insert it.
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
  const modeAlgo = document.getElementById("mode-algo");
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
  const quickRecentBtn = document.getElementById("quick-recent-btn");
  const quickStudioBtn = document.getElementById("quick-studio-btn");
  const openPanelBtn = document.getElementById("open-panel-btn");

  let currentMode = "algo";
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

  let contextRules = [
    { id: "react_tailwind", name: "Next.js 16 + Tailwind CSS v4", desc: "Production React 19 rules, responsive styling, anti-slop guidelines", active: true },
    { id: "fastapi", name: "Python FastAPI Architecture", desc: "Strict typing, Pydantic v2, and async DB patterns", active: true },
    { id: "exec_tone", name: "Executive Strategic Tone", desc: "Zero conversational fluff, bulleted takeaways & KPI focus", active: false },
    { id: "security", name: "OWASP & Input Validation", desc: "Strict input sanitization, rate limiting, and defensive bounds", active: true },
  ];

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
  const MODE_NAMES = { algo: "Instant", device: "On-device", api: "Cloud" };
  const PROVIDER_LABELS = {
    openai: "OpenAI",
    anthropic: "Anthropic",
    google: "Google",
    openrouter: "OpenRouter",
    nvidia: "NVIDIA",
  };

  function detectProvider(key) {
    const trimmed = (key || "").trim();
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

  function getActiveContextList() {
    return contextRules
      .filter((r) => r.active)
      .map((r) => (r.content ? r.content : `${r.name}: ${r.desc}`));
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

  // ---------- 2. Draft persistence (mode, tone, context, input, result) ----------
  const DRAFT_KEY = "pp_popup_draft";

  function saveDraft() {
    const resultVisible = !!(panelResult && panelResult.style.display !== "none");
    try {
      chrome.storage.local.set({
        [DRAFT_KEY]: {
          input: input ? input.value : "",
          mode: currentMode,
          tone: currentTone,
          context: contextRules.map((r) => ({ id: r.id, active: r.active })),
          result: resultVisible ? (enhancedResult || "") : "",
          raw: rawPromptMemory || "",
          source: resultVisible ? (lastResultSource || "") : "",
          fallbackReason: resultVisible ? (lastFallbackReason || "") : "",
        },
      });
    } catch {}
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

  function restoreDraft() {
    try {
      chrome.storage.local.get(DRAFT_KEY, (data) => {
        const draft = data?.[DRAFT_KEY];
        if (!draft) {
          autoFillFromActiveTab();
          return;
        }
        if (draft.mode && MODE_NAMES[draft.mode]) {
          setMode(draft.mode, { persist: false });
        }
        if (Array.isArray(draft.context)) {
          draft.context.forEach((saved) => {
            const rule = contextRules.find((r) => r.id === saved.id);
            if (rule) rule.active = !!saved.active;
          });
          updateContextPicker();
        }
        if (draft.tone && TONE_LABELS[draft.tone]) {
          currentTone = draft.tone;
          document.querySelectorAll(".tone-pill-btn, .tone-chip").forEach((c) => {
            c.classList.toggle("active", c.getAttribute("data-tone") === draft.tone);
          });
        }
        if (draft.input && input && !input.value.trim()) {
          input.value = draft.input;
          input.dispatchEvent(new Event("input"));
        }
        if (draft.raw) rawPromptMemory = draft.raw;
        if (draft.result) {
          lastResultSource = draft.source || "";
          lastFallbackReason = draft.fallbackReason || "";
          showResultView(draft.result, "", lastResultSource, lastFallbackReason);
        } else {
          autoFillFromActiveTab();
        }
      });
    } catch {
      autoFillFromActiveTab();
    }
  }

  try {
    chrome.runtime?.onMessage.addListener((msg) => {
      if ((msg.action === "tokenStateUpdate" || msg.action === "tokenUpdate") && (msg.data || msg.platform)) {
        applyLiveTokenState(msg.data || msg);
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
    const count = contextRules.filter((r) => r.active).length;
    contextPickerCount.textContent = count === 0 ? "none" : `${count} rule${count === 1 ? "" : "s"}`;
  }
  updateContextPicker();

  // ---------- 5. Engine Switcher ----------
  const ENGINE_LABELS = { algo: "Enhance prompt", device: "Enhance on-device", api: "Enhance with cloud" };

  function updateEnhanceButtonLabel() {
    if (btnText) btnText.textContent = ENGINE_LABELS[currentMode] || ENGINE_LABELS.algo;
    if (enhanceBtn) enhanceBtn.title = `Shortcut: ${ENTER_HINT}`;
    if (btnKbdPill) {
      btnKbdPill.textContent = ENTER_HINT;
      btnKbdPill.hidden = false;
    }
    if (headerEngineStatus) {
      headerEngineStatus.textContent = MODE_NAMES[currentMode] || "Instant";
    }
  }

  function setMode(mode, { persist = true } = {}) {
    currentMode = MODE_NAMES[mode] ? mode : "algo";
    [[modeApi, "api"], [modeAlgo, "algo"], [modeDevice, "device"]].forEach(([btn, m]) => {
      if (!btn) return;
      btn.classList.toggle("active", currentMode === m);
      btn.setAttribute("aria-pressed", String(currentMode === m));
    });
    hideCloudError();
    updateEnhanceButtonLabel();
    if (persist) saveDraft();
  }

  if (modeApi) modeApi.addEventListener("click", () => setMode("api"));
  if (modeAlgo) modeAlgo.addEventListener("click", () => setMode("algo"));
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
  quickRecentBtn?.addEventListener("click", () => {
    setLibraryTab("history");
    switchTab(tabBtnLibrary, panelLibrary);
  });

  if (openPanelBtn && chrome.sidePanel?.open) {
    openPanelBtn.hidden = false;
    openPanelBtn.addEventListener("click", () => {
      saveDraft();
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
      recognitionInstance = new SpeechRecognition();
      recognitionInstance.continuous = false;
      recognitionInstance.interimResults = true;

      recognitionInstance.onstart = () => {
        isListening = true;
        voiceBtn.classList.add("recording");
        const span = voiceBtn.querySelector("span");
        if (span) span.textContent = "Listening...";
      };

      recognitionInstance.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map((r) => r[0].transcript)
          .join("");
        if (input && transcript) {
          input.value = (input.value ? input.value + " " : "") + transcript;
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
    if (authData?.authenticated && authData.user) {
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
  function renderKeyCardMeta(meta) {
    const hasKey = !!(meta?.hasKey || meta?.maskedKey);
    const provider = meta?.provider || "";

    if (providerSelect && provider && PROVIDER_LABELS[provider]) {
      providerSelect.value = provider;
    }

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

  function renderSettings() {
    updateHealthDisplay();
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
      // Keep auto-detect visual feedback without forcing override
    }
  });

  providerSelect?.addEventListener("change", () => {
    const chosen = providerSelect.value;
    if (chosen && chosen !== "auto") {
      chrome.runtime.sendMessage({ action: "saveApiKey", provider: chosen, keepExistingKey: true }, () => {
        if (detectedProviderBadge) detectedProviderBadge.textContent = PROVIDER_LABELS[chosen] || chosen;
      });
    }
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
    chrome.runtime.sendMessage({ action: "saveApiKey", apiKey: rawKey, provider: chosenProvider }, (r) => {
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
        original: orig.slice(0, 160),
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

      historyTimelineList.innerHTML = list.map((item) => `
        <div class="history-item">
          <div class="history-item-main">
            <div class="history-item-title">${escapeHtml(item.original)}</div>
            <div class="history-item-meta">${escapeHtml(item.timestamp)} · ${escapeHtml(TONE_LABELS[item.tone] || item.tone || "")}</div>
          </div>
          <button type="button" class="load-hist-btn" data-id="${escapeHtml(item.id)}">Load</button>
        </div>
      `).join("");

      historyTimelineList.querySelectorAll(".load-hist-btn").forEach((b) => {
        b.addEventListener("click", () => {
          const id = b.getAttribute("data-id");
          const target = list.find((x) => x.id === id);
          if (target && input) {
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

  function showCloudError(message) {
    if (cloudErrorText) cloudErrorText.textContent = message || "Cloud enhancement failed.";
    if (cloudErrorBanner) cloudErrorBanner.classList.add("is-visible");
  }

  function hideCloudError() {
    if (cloudErrorBanner) cloudErrorBanner.classList.remove("is-visible");
  }

  cloudRetryBtn?.addEventListener("click", () => {
    hideCloudError();
    triggerCompilation();
  });

  cloudUseInstantBtn?.addEventListener("click", () => {
    hideCloudError();
    const rawText = input ? input.value.trim() : rawPromptMemory;
    if (!rawText) return;
    rawPromptMemory = rawText;
    const instantResult = synthesizeLocalPrompt(rawText);
    saveToHistory(rawText, instantResult, currentTone);
    showResultView(instantResult, "0ms", "Local Engine (offline)", "");
    showToast("Local Engine (offline)");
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
    let resultSource = "Local Engine (offline)";
    let fallbackReason = "";

    // Mode 1: Instant — full backend deterministic engine with seamless offline fallback
    if (currentMode === "algo") {
      const res = await sendEnhanceMessage(
        {
          action: "enhancePrompt",
          mode: "algo",
          text: rawText,
          tone: currentTone,
          activeContext: getActiveContextList(),
        },
        15000
      );
      if (res?.success && res.data?.enhanced) {
        finalResult = res.data.enhanced;
        resultSource = "Prompt+ Engine";
      } else {
        finalResult = synthesizeLocalPrompt(rawText);
        resultSource = "Local Engine (offline)";
      }
    }

    // Mode 2: On-device (Chrome Gemini Nano) — falls back ONLY to local deterministic engine, NEVER to cloud
    else if (currentMode === "device") {
      try {
        const lm = window.LanguageModel || window.ai?.languageModel;
        if (lm) {
          let avail = "unavailable";
          if (typeof lm.capabilities === "function") {
            const c = await lm.capabilities();
            avail = c?.available === "readily" ? "available" : c?.available === "after-download" ? "downloading" : "unavailable";
          } else if (typeof lm.availability === "function") {
            avail = await lm.availability();
          }
          if (avail === "available" || avail === "readily") {
            const systemPrompt = "You are Gemini Nano Prompt Architect — Google's on-device AI prompt optimization engine. Transform the raw prompt into a clean, cohesive, production-grade Master Prompt in natural prose. Do NOT format as a point-wise list or code-like tags. Output ONLY the finalized prompt without conversational chatter or markdown fences. Seamlessly include expert role, clear objective, context, guardrails, and output format.";
            const userPrompt = `[RAW PROMPT TO OPTIMIZE]\n"""\n${rawText}\n"""\n\nCompile the clean, cohesive prompt now:`;
            let session = null;
            try {
              session = await lm.create({ systemPrompt, temperature: 0.1, topK: 1 });
              finalResult = await session.prompt(userPrompt);
            } catch {
              session = await lm.create({ temperature: 0.1, topK: 1 });
              finalResult = await session.prompt(`${systemPrompt}\n\n${userPrompt}`);
            }
            if (session) session.destroy();
            if (finalResult && finalResult.trim().length > 20) {
              resultSource = "On-device model (Gemini Nano)";
            } else {
              finalResult = "";
            }
          }
        }
      } catch {}

      if (!finalResult) {
        finalResult = synthesizeLocalPrompt(rawText);
        resultSource = "Local deterministic engine";
        fallbackReason = "Chrome on-device model unavailable on this browser; used local engine.";
      }
    }

    // Mode 3: Cloud — sends activeContext, shows inline error with Retry / Use Instant on failure
    else if (currentMode === "api") {
      const res = await sendEnhanceMessage(
        {
          action: "enhancePrompt",
          text: rawText,
          mode: "api",
          tone: currentTone,
          activeContext: getActiveContextList(),
        },
        30000
      );

      if (res?.success && res.data?.enhanced) {
        finalResult = res.data.enhanced;
        const provider = res.data.provider ? ` (${res.data.provider})` : "";
        resultSource = res.data.source === "engine"
          ? "Deterministic engine"
          : res.data.source === "local-template"
            ? "Local template (offline)"
            : `Cloud model${provider}`;
        if (res.data.fallback) {
          fallbackReason = res.data.fallbackReason || "Cloud model unavailable; server returned fallback.";
        }
      } else {
        finishButton(false);
        showCloudError(res?.error || "Cloud enhancement failed. Check your connection or API key.");
        return;
      }
    }

    const elapsedMs = Date.now() - compileStartTime;
    finishButton(true);

    saveToHistory(rawText, finalResult, currentTone);
    showResultView(finalResult, `${Math.max(0, elapsedMs)}ms`, resultSource, fallbackReason);
    showToast(resultSource);
  }

  if (enhanceBtn) {
    enhanceBtn.addEventListener("click", triggerCompilation);
  }

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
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

  function showResultView(text, latency, source, fallbackReason = "") {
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
    saveDraft();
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
      chrome.tabs.sendMessage(tab.id, { action: "injectEnhanced", enhanced: enhancedResult }, async (r) => {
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
  quickStudioBtn?.addEventListener("click", openStudio);
});
