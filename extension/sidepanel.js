/**
 * Prompt+ Architect AI — Side Panel Workspace.
 * Full workspace: Write, Library, History, Context rules, and Settings.
 * Reuses background worker routing (enhancePrompt, saveToCloudPrompt, syncAuth, getApiKeyMeta, getTokenState).
 */
document.addEventListener("DOMContentLoaded", () => {
  const SAVED_PROMPTS_KEY = "pp_saved_prompts_v1";
  const HISTORY_KEY = "pp_prompt_history_v1";
  const CONTEXT_KEY = "pp_chat_context_v1";

  const OPEN_IN_DESTINATIONS = {
    chatgpt: { label: "ChatGPT", url: "https://chatgpt.com/" },
    claude: { label: "Claude", url: "https://claude.ai/" },
    gemini: { label: "Gemini", url: "https://gemini.google.com/" },
    deepseek: { label: "DeepSeek", url: "https://chat.deepseek.com/" },
    grok: { label: "Grok", url: "https://grok.com/" },
    perplexity: { label: "Perplexity", url: "https://www.perplexity.ai/" },
  };

  const CONTEXT_RULES = [
    {
      id: "concise",
      title: "Concise output",
      text: "Keep the response concise, structured, and free of filler.",
    },
    {
      id: "verify",
      title: "Verify assumptions",
      text: "State assumptions explicitly and identify missing details instead of guessing.",
    },
    {
      id: "code-first",
      title: "Production code standards",
      text: "Provide complete, idiomatic code with clear error handling and no placeholder stubs.",
    },
    {
      id: "no-hallucination",
      title: "Strict factual grounding",
      text: "Only state facts, APIs, or results directly supported by the provided context.",
    },
  ];

  const BUILTIN_TEMPLATES = [
    {
      id: "tpl-debug",
      title: "Root-cause debugger",
      tone: "code",
      body: "Analyze the following error and code. Identify the root cause, explain why it happens, and provide the minimal fix with verification steps.",
    },
    {
      id: "tpl-spec",
      title: "Architecture & trade-off review",
      tone: "deep",
      body: "Review this design proposal. List key risks, edge cases, scaling bottlenecks, and concrete alternatives with trade-offs.",
    },
    {
      id: "tpl-exec",
      title: "Executive summary",
      tone: "exec",
      body: "Summarize the following material for leadership: key decision needed, top 3 impacts, risks, and recommended next step.",
    },
  ];

  // DOM elements
  const headerVersionPill = document.getElementById("header-version-pill");
  const headerStatusMeta = document.getElementById("header-status-meta");
  const settingsToggleBtn = document.getElementById("settings-toggle-btn");
  const settingsBackBtn = document.getElementById("settings-back-btn");
  const studioLink = document.getElementById("studio-link");

  const navTabs = [
    { btn: document.getElementById("tab-write"), view: document.getElementById("view-write"), name: "write" },
    { btn: document.getElementById("tab-library"), view: document.getElementById("view-library"), name: "library" },
    { btn: document.getElementById("tab-history"), view: document.getElementById("view-history"), name: "history" },
  ];
  const viewSettings = document.getElementById("view-settings");

  const chatUsageBtn = document.getElementById("chat-usage-btn");
  const chatUsageBody = document.getElementById("chat-usage-body");
  const destinationLabel = document.getElementById("destination-label");
  const chatUsageSummary = document.getElementById("chat-usage-summary");
  const chatUsageNote = document.getElementById("chat-usage-note");
  const usageTokens = document.getElementById("usage-tokens");
  const usageLimit = document.getElementById("usage-limit");
  const usageTurns = document.getElementById("usage-turns");
  const usagePace = document.getElementById("usage-pace");
  const useChatDraftBtn = document.getElementById("use-chat-draft-btn");
  const saveChatCtxBtn = document.getElementById("save-chat-ctx-btn");
  const insertSavedCtxBtn = document.getElementById("insert-saved-ctx-btn");

  const input = document.getElementById("input");
  const charCount = document.getElementById("char-count");
  const tokenEstimate = document.getElementById("token-estimate");
  const recoverableBanner = document.getElementById("recoverable-draft-banner");
  const recoverableText = document.getElementById("recoverable-draft-text");
  const recoverDraftBtn = document.getElementById("recover-draft-btn");
  const dismissRecoverBtn = document.getElementById("dismiss-recover-btn");

  const contextDisclosureBtn = document.getElementById("context-disclosure-btn");
  const contextDisclosureBody = document.getElementById("context-disclosure-body");
  const contextCountLabel = document.getElementById("context-count-label");
  const contextRulesList = document.getElementById("context-rules-list");
  const contextRulePreview = document.getElementById("context-rule-preview");

  const enhanceBtn = document.getElementById("enhance-btn");
  const btnText = document.getElementById("btn-text");
  const statusEl = document.getElementById("status");
  const cancelEnhanceBtn = document.getElementById("cancel-enhance-btn");
  const cloudErrorBanner = document.getElementById("cloud-error-banner");
  const cloudErrorText = document.getElementById("cloud-error-text");
  const retryCloudBtn = document.getElementById("retry-cloud-btn");
  const fallbackInstantBtn = document.getElementById("fallback-instant-btn");

  const reviewSwitch = document.getElementById("review-switch");
  const reviewTabOutput = document.getElementById("review-tab-output");
  const reviewTabChanges = document.getElementById("review-tab-changes");
  const outputBody = document.getElementById("output-body");
  const diffPane = document.getElementById("diff-pane");
  const diffBefore = document.getElementById("diff-before");
  const diffAfter = document.getElementById("diff-after");

  const copyBtn = document.getElementById("copy-btn");
  const copyBtnLabel = document.getElementById("copy-btn-label");
  const saveLibraryBtn = document.getElementById("save-library-btn");
  const applyBtn = document.getElementById("apply-btn");
  const applyBtnLabel = document.getElementById("apply-btn-label");
  const openInBtn = document.getElementById("open-in-btn");
  const openInMenu = document.getElementById("open-in-menu");

  const librarySearch = document.getElementById("library-search");
  const libFilterSaved = document.getElementById("lib-filter-saved");
  const libFilterTemplates = document.getElementById("lib-filter-templates");
  const libraryList = document.getElementById("library-list");

  const historyList = document.getElementById("history-list");
  const clearHistoryBtn = document.getElementById("clear-history-btn");

  const settingsAccountVal = document.getElementById("settings-account-val");
  const settingsHealthVal = document.getElementById("settings-health-val");
  const settingsSyncBtn = document.getElementById("settings-sync-btn");
  const settingsKeyVal = document.getElementById("settings-key-val");

  if (headerVersionPill) headerVersionPill.textContent = `v${chrome.runtime.getManifest().version}`;

  const wsUtils = window.PromptPlusWorkspaceState;
  let workspaceState = wsUtils
    ? wsUtils.createEmptyState({ tone: "human" })
    : {
        version: 1,
        draftId: "draft_local",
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
  let isHydrated = false;
  let workspaceQueue = Promise.resolve();
  let inFlightWorkspaceUpdates = 0;
  const pendingLocalEchoRevisions = new Set();
  let inputSyncTimer = null;
  let recoverableDraftItem = null;
  let retryWithAuto = false;
  let activeCompilationId = null;

  let currentView = "write";
  let currentMode = "device";
  let savedModel = "auto";
  let currentTone = "human";
  let activeContext = [];
  let output = "";
  let rawPrompt = "";
  let currentSource = "";
  let libraryFilter = "saved";
  let connectionLabel = "Not checked";
  let activePlatform = "";

  function countTokens(text) {
    if (!text) return 0;
    if (window.PromptPlusTokenizer && typeof window.PromptPlusTokenizer.count === "function") {
      return window.PromptPlusTokenizer.count(text);
    }
    return Math.ceil(text.length / 3.8);
  }

  function sendMessageAsync(message, timeoutMs = 30000) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), timeoutMs);
      try {
        chrome.runtime.sendMessage(message, (res) => {
          clearTimeout(timer);
          if (chrome.runtime?.lastError) resolve(null);
          else resolve(res);
        });
      } catch {
        clearTimeout(timer);
        resolve(null);
      }
    });
  }

  function engineLabel(mode) {
    if (mode === "api") return "Cloud";
    return "On-device";
  }

  function updateHeaderMeta() {
    if (!headerStatusMeta) return;
    headerStatusMeta.textContent = `${connectionLabel} · ${engineLabel(currentMode)}`;
  }

  function setStatus(message, isErr = false) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle("err", isErr);
  }

  function hideCloudError() {
    if (cloudErrorBanner) cloudErrorBanner.hidden = true;
  }

  function showCloudError(message) {
    if (cloudErrorText) cloudErrorText.textContent = message || "Cloud enhancement failed.";
    if (cloudErrorBanner) cloudErrorBanner.hidden = false;
  }

  // ---------- Shared Workspace State ----------
  function queueWorkspaceUpdate(patch) {
    workspaceQueue = workspaceQueue.then(async () => {
      const baseRevision = workspaceState?.revision ?? 0;
      const expectedNextRevision = baseRevision + 1;
      inFlightWorkspaceUpdates += 1;
      pendingLocalEchoRevisions.add(expectedNextRevision);
      try {
        const res = await sendMessageAsync(
          {
            action: "updateWorkspaceState",
            baseRevision,
            patch,
          },
          4000
        );
        if (res?.success && res.state) {
          workspaceState = res.state;
        } else if (res?.stale && res.state) {
          workspaceState = res.state;
        }
        return res;
      } finally {
        inFlightWorkspaceUpdates = Math.max(0, inFlightWorkspaceUpdates - 1);
        setTimeout(() => pendingLocalEchoRevisions.delete(expectedNextRevision), 250);
      }
    });
    return workspaceQueue;
  }

  function savePanelDraft(extraPatch = {}) {
    if (!isHydrated) return Promise.resolve();
    const patch = {
      input: input ? input.value : "",
      tone: currentTone,
      mode: currentMode,
      context: [...activeContext],
      result: output || "",
      resultSource: currentSource || "",
      ...extraPatch,
    };
    return queueWorkspaceUpdate(patch);
  }

  function flushInputSync() {
    if (inputSyncTimer) {
      clearTimeout(inputSyncTimer);
      inputSyncTimer = null;
    }
    return savePanelDraft();
  }

  function applyWorkspaceStateToUI(state) {
    if (!state || typeof state !== "object") return;
    if (state.mode) {
      setMode(state.mode === "api" ? "api" : "device", false);
    }
    if (state.tone) {
      setTone(state.tone, false);
    }
    if (Array.isArray(state.context)) {
      activeContext = state.context.filter((t) => typeof t === "string");
      renderContextRules();
    }
    if (input && document.activeElement !== input && !inputSyncTimer && input.value !== (state.input || "")) {
      input.value = state.input || "";
      updateMetrics();
    }
    if (document.activeElement !== outputBody) {
      if (state.result) {
        showResult(state.result, state.resultSource || "Restored draft", false, false);
      } else if (output) {
        output = "";
        currentSource = "";
        if (outputBody) {
          outputBody.textContent = "";
          outputBody.hidden = true;
        }
        if (diffPane) diffPane.hidden = true;
        if (reviewSwitch) reviewSwitch.hidden = true;
        updateDiffAndButtons();
      }
    }
    if (!state.pendingRequestId) {
      if (enhanceBtn) enhanceBtn.disabled = false;
      if (btnText) btnText.textContent = "Enhance prompt";
      if (cancelEnhanceBtn) cancelEnhanceBtn.hidden = true;
    }
  }

  async function hydrateWorkspaceState() {
    const res = await sendMessageAsync({ action: "getWorkspaceState" }, 4000);
    if (res?.success && res.state) {
      workspaceState = res.state;
      applyWorkspaceStateToUI(workspaceState);
      if (Array.isArray(res.recoverable) && res.recoverable.length > 0) {
        recoverableDraftItem = res.recoverable[0];
        if (recoverableText) {
          const srcLabel = recoverableDraftItem.source === "popup" ? "popup" : "panel";
          recoverableText.textContent = `A previous ${srcLabel} draft was preserved during migration.`;
        }
        if (recoverableBanner) recoverableBanner.hidden = false;
      }
    }
    isHydrated = true;
  }

  recoverDraftBtn?.addEventListener("click", async () => {
    if (!recoverableDraftItem?.draft) return;
    const d = recoverableDraftItem.draft;
    recoverableDraftItem = null;
    if (recoverableBanner) recoverableBanner.hidden = true;
    await queueWorkspaceUpdate({
      input: d.input || "",
      tone: d.tone || "human",
      mode: d.mode === "api" ? "api" : "device",
      context: Array.isArray(d.context) ? d.context : [],
      result: d.result || "",
      resultSource: d.resultSource || "Recovered draft",
      pendingRequestId: null,
    });
    applyWorkspaceStateToUI(workspaceState);
    setStatus("Restored preserved draft.");
  });

  dismissRecoverBtn?.addEventListener("click", () => {
    recoverableDraftItem = null;
    if (recoverableBanner) recoverableBanner.hidden = true;
  });

  function updateMetrics() {
    const raw = input ? input.value : "";
    if (charCount) charCount.textContent = `${raw.length} char${raw.length === 1 ? "" : "s"}`;
    if (tokenEstimate) tokenEstimate.textContent = `~${countTokens(raw)} tokens`;
  }

  input?.addEventListener("input", () => {
    updateMetrics();
    const hadPending = Boolean(workspaceState?.pendingRequestId);
    if (hadPending) {
      activeCompilationId = null;
      workspaceState = { ...workspaceState, pendingRequestId: null };
      if (enhanceBtn) enhanceBtn.disabled = false;
      if (btnText) btnText.textContent = "Enhance prompt";
      if (cancelEnhanceBtn) cancelEnhanceBtn.hidden = true;
      setStatus("Draft edited; pending enhancement cancelled.");
    }
    if (inputSyncTimer) clearTimeout(inputSyncTimer);
    inputSyncTimer = setTimeout(() => {
      inputSyncTimer = null;
      void savePanelDraft(hadPending ? { pendingRequestId: null } : {});
    }, 150);
  });

  function setTone(tone, persist = true) {
    currentTone = tone || "human";
    document.querySelectorAll(".tone-pill-btn").forEach((c) => {
      c.classList.toggle("active", c.getAttribute("data-tone") === currentTone);
    });
    if (persist) savePanelDraft();
  }

  document.querySelectorAll(".tone-pill-btn").forEach((pill) => {
    pill.addEventListener("click", () => setTone(pill.getAttribute("data-tone") || "human"));
  });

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

  function setMode(mode, persist = true) {
    currentMode = mode === "api" ? "api" : "device";
    [
      [document.getElementById("mode-device"), "device"],
      [document.getElementById("mode-api"), "api"],
    ].forEach(([btn, m]) => {
      if (!btn) return;
      btn.classList.toggle("active", currentMode === m);
      btn.setAttribute("aria-pressed", String(currentMode === m));
    });
    hideCloudError();
    updateHeaderMeta();
    if (persist) savePanelDraft();
  }

  document.getElementById("mode-device")?.addEventListener("click", () => setMode("device"));
  document.getElementById("mode-api")?.addEventListener("click", () => setMode("api"));
  setMode(currentMode, false);

  // ---------- Context Rules Disclosure ----------
  function updateContextCount() {
    if (!contextCountLabel) return;
    contextCountLabel.textContent = activeContext.length
      ? `${activeContext.length} rule${activeContext.length === 1 ? "" : "s"} active`
      : "None selected";
  }

  function updateContextPreview() {
    if (!contextRulePreview) return;
    if (!activeContext.length) {
      contextRulePreview.hidden = true;
      contextRulePreview.textContent = "";
      return;
    }
    contextRulePreview.hidden = false;
    contextRulePreview.innerHTML = "";
    const label = document.createElement("span");
    label.className = "context-rule-preview-label";
    label.textContent = "Preview of rule text attached to prompt:";
    const body = document.createElement("div");
    body.textContent = activeContext.join("\n");
    contextRulePreview.appendChild(label);
    contextRulePreview.appendChild(body);
  }

  function renderContextRules() {
    if (!contextRulesList) return;
    contextRulesList.innerHTML = "";
    CONTEXT_RULES.forEach((rule) => {
      const label = document.createElement("label");
      label.className = "context-rule-item";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = activeContext.includes(rule.text);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          if (!activeContext.includes(rule.text)) activeContext.push(rule.text);
        } else {
          activeContext = activeContext.filter((item) => item !== rule.text);
        }
        updateContextCount();
        updateContextPreview();
        void savePanelDraft();
      });
      const textWrap = document.createElement("span");
      const title = document.createElement("span");
      title.className = "context-rule-title";
      title.textContent = rule.title;
      const desc = document.createElement("span");
      desc.className = "context-rule-desc";
      desc.textContent = rule.text;
      textWrap.appendChild(title);
      textWrap.appendChild(desc);
      label.appendChild(checkbox);
      label.appendChild(textWrap);
      contextRulesList.appendChild(label);
    });
    updateContextCount();
    updateContextPreview();
  }

  contextDisclosureBtn?.addEventListener("click", () => {
    const expanded = contextDisclosureBtn.getAttribute("aria-expanded") === "true";
    contextDisclosureBtn.setAttribute("aria-expanded", String(!expanded));
    if (contextDisclosureBody) contextDisclosureBody.hidden = expanded;
  });

  renderContextRules();

  // ---------- Destination & Chat Usage Disclosure ----------
  chatUsageBtn?.addEventListener("click", () => {
    const expanded = chatUsageBtn.getAttribute("aria-expanded") === "true";
    chatUsageBtn.setAttribute("aria-expanded", String(!expanded));
    if (chatUsageBody) chatUsageBody.hidden = expanded;
  });

  function applyTokenState(state) {
    if (!state) {
      activePlatform = "";
      if (destinationLabel) destinationLabel.textContent = "Active tab: No chat detected";
      if (chatUsageSummary) chatUsageSummary.textContent = "Chat usage";
      if (chatUsageNote) chatUsageNote.textContent = "Open a supported AI chat to view visible message usage.";
      if (applyBtnLabel) applyBtnLabel.textContent = "Apply to chat";
      if (saveChatCtxBtn) saveChatCtxBtn.disabled = true;
      return;
    }
    if (saveChatCtxBtn) saveChatCtxBtn.disabled = false;
    activePlatform = state.platform || "chat";
    const siteLabel = activePlatform.charAt(0).toUpperCase() + activePlatform.slice(1);
    if (destinationLabel) destinationLabel.textContent = `Destination: ${siteLabel}`;
    if (applyBtnLabel) applyBtnLabel.textContent = `Insert into ${siteLabel}`;
    if (usageTokens) usageTokens.textContent = String(state.conversationTokens ?? 0);
    if (usageLimit) {
      usageLimit.textContent = state.contextLimitKnown && state.contextLimit
        ? `${state.contextLimit.toLocaleString()} tok`
        : "Capacity unknown";
    }
    if (usageTurns) usageTurns.textContent = String(state.turnCount ?? 0);
    if (usagePace) usagePace.textContent = state.burnRate || "steady";
    if (chatUsageSummary) {
      chatUsageSummary.textContent = state.contextLimitKnown
        ? `${state.percentUsed ?? 0}% used`
        : `${state.conversationTokens ?? 0} tok visible`;
    }
    if (chatUsageNote) {
      chatUsageNote.textContent = state.contextLimitKnown
        ? "Visible messages only."
        : "Visible messages only. Capacity unknown.";
    }
  }

  async function refreshTokenAndChatContext() {
    const tokenRes = await sendMessageAsync({ action: "getTokenState" }, 4000);
    applyTokenState(tokenRes?.data || null);

    chrome.storage.local.get(CONTEXT_KEY, (data) => {
      const saved = data?.[CONTEXT_KEY];
      if (insertSavedCtxBtn) insertSavedCtxBtn.disabled = !(saved && Array.isArray(saved.turns) && saved.turns.length);
    });
  }

  chrome.runtime.onMessage?.addListener((msg) => {
    if (msg?.action === "tokenStateUpdate" && msg.data) {
      applyTokenState(msg.data);
    } else if (msg?.action === "workspaceStateChanged" && msg.state) {
      const incoming = msg.state;
      const sameDraft = workspaceState && incoming.draftId === workspaceState.draftId;
      const isLocalEcho = sameDraft && (inFlightWorkspaceUpdates > 0 || pendingLocalEchoRevisions.has(incoming.revision));
      if (!sameDraft || incoming.revision > (workspaceState?.revision ?? -1)) {
        workspaceState = incoming;
        if (!isLocalEcho) {
          applyWorkspaceStateToUI(incoming);
        }
      }
    }
  });

  try {
    chrome.tabs?.onActivated?.addListener(() => {
      void refreshTokenAndChatContext();
    });
    chrome.tabs?.onUpdated?.addListener((_tabId, changeInfo, tab) => {
      if (tab?.active && (changeInfo.status === "complete" || changeInfo.url)) {
        void refreshTokenAndChatContext();
      }
    });
  } catch {}

  try {
    chrome.storage.onChanged?.addListener((changes, area) => {
      if (area === "local" && changes[CONTEXT_KEY]) {
        const saved = changes[CONTEXT_KEY].newValue || null;
        if (insertSavedCtxBtn) insertSavedCtxBtn.disabled = !(saved && Array.isArray(saved.turns) && saved.turns.length);
      }
    });
  } catch {}

  useChatDraftBtn?.addEventListener("click", () => {
    chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];
      if (!tab?.id) return;
      chrome.tabs.sendMessage(tab.id, { action: "getActivePrompt" }, (res) => {
        if (chrome.runtime?.lastError || !res?.success) {
          setStatus("No chat draft available on this tab.", true);
          return;
        }
        const draftText = res.text || "";
        if (!draftText.trim()) {
          setStatus("The active chat input is empty.");
          return;
        }
        if (input) {
          input.value = draftText;
          updateMetrics();
          savePanelDraft();
        }
        setStatus("Imported draft from active chat.");
      });
    });
  });

  saveChatCtxBtn?.addEventListener("click", () => {
    chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];
      if (!tab?.id) return;
      chrome.tabs.sendMessage(tab.id, { action: "saveChatContext" }, (res) => {
        if (chrome.runtime?.lastError || !res?.success) {
          setStatus(res?.error || "Could not save chat context on this tab.", true);
          return;
        }
        if (insertSavedCtxBtn) insertSavedCtxBtn.disabled = false;
        const count = res.turnCount || 0;
        setStatus(`Saved ${count} visible message${count === 1 ? "" : "s"} from ${res.platformName || "this chat"}.`);
      });
    });
  });

  insertSavedCtxBtn?.addEventListener("click", () => {
    chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];
      if (!tab?.id) return;
      chrome.tabs.sendMessage(tab.id, { action: "insertSavedContext" }, (res) => {
        if (chrome.runtime?.lastError || !res?.success) {
          setStatus(res?.error || "Could not open context review on this tab.", true);
          return;
        }
        setStatus("Opened context transfer review in the active chat.");
      });
    });
  });

  // ---------- Navigation ----------
  function switchView(name) {
    currentView = name;
    const isSettings = name === "settings";
    if (viewSettings) viewSettings.hidden = !isSettings;
    if (settingsToggleBtn) {
      settingsToggleBtn.classList.toggle("active", isSettings);
      settingsToggleBtn.setAttribute("aria-expanded", String(isSettings));
    }
    navTabs.forEach(({ btn, view, name: tabName }) => {
      const active = !isSettings && tabName === name;
      if (view) view.hidden = !active;
      if (btn) {
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-selected", String(active));
      }
    });
    if (name === "library") renderLibrary();
    if (name === "history") renderHistory();
    if (name === "settings") void refreshSettings();
  }

  navTabs.forEach(({ btn, name }) => {
    btn?.addEventListener("click", () => switchView(name));
  });

  settingsToggleBtn?.addEventListener("click", () => {
    switchView(currentView === "settings" ? "write" : "settings");
  });
  settingsBackBtn?.addEventListener("click", () => switchView("write"));

  // ---------- Result Review ----------
  function setReviewMode(mode) {
    const showingChanges = mode === "changes";
    if (outputBody) outputBody.hidden = showingChanges;
    if (diffPane) diffPane.hidden = !showingChanges;
    [reviewTabOutput, reviewTabChanges].forEach((tab) => {
      if (!tab) return;
      const active = tab === (showingChanges ? reviewTabChanges : reviewTabOutput);
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-pressed", String(active));
    });
  }

  reviewTabOutput?.addEventListener("click", () => setReviewMode("output"));
  reviewTabChanges?.addEventListener("click", () => setReviewMode("changes"));

  function updateDiffAndButtons() {
    let changed = false;
    if (diffBefore && diffAfter && window.PromptPlusDiff) {
      const review = window.PromptPlusDiff.highlight(rawPrompt, output);
      diffBefore.innerHTML = review.before;
      diffAfter.innerHTML = review.after;
      changed = !!review.changed;
    }
    if (reviewSwitch) reviewSwitch.hidden = !changed;
    if (copyBtn) copyBtn.disabled = !output;
    if (saveLibraryBtn) saveLibraryBtn.disabled = !output;
    if (applyBtn) applyBtn.disabled = !output;
    if (openInBtn) openInBtn.disabled = !output;
  }

  outputBody?.addEventListener("input", () => {
    output = outputBody.innerText || "";
    const editedLabel = currentSource.includes("Edited locally") ? currentSource : `${currentSource} · Edited locally`;
    setStatus(editedLabel);
    updateDiffAndButtons();
    void savePanelDraft();
  });

  function showResult(text, source, recordHistory = true, persist = true) {
    output = text;
    currentSource = source || "Done";
    rawPrompt = input ? input.value.trim() : rawPrompt;
    if (outputBody) {
      outputBody.textContent = text;
      outputBody.hidden = false;
    }
    updateDiffAndButtons();
    const hasDiff = reviewSwitch && !reviewSwitch.hidden;
    setReviewMode(hasDiff ? "changes" : "output");
    setStatus(currentSource);
    if (persist) {
      void savePanelDraft({
        result: output,
        resultRevision: workspaceState?.revision ?? null,
        resultSource: currentSource,
        pendingRequestId: null,
      });
    }
    if (recordHistory && rawPrompt && output) {
      appendHistory({
        id: `hist-${Date.now()}`,
        original: rawPrompt,
        result: output,
        enhanced: output,
        source: currentSource,
        tone: currentTone,
        mode: currentMode,
        createdAt: Date.now(),
      });
    }
  }

  // ---------- On-Device Gemini Nano (Local Fallback ONLY) ----------
  async function runOnDeviceNano(rawText) {
    try {
      const lm = window.LanguageModel || window.ai?.languageModel;
      if (!lm) return null;
      let avail = "unavailable";
      if (typeof lm.capabilities === "function") {
        const c = await lm.capabilities();
        avail = c?.available === "readily" ? "available" : c?.available === "after-download" ? "downloading" : "unavailable";
      } else if (typeof lm.availability === "function") {
        avail = await lm.availability();
      }
      if (avail !== "available" && avail !== "readily") return null;

      const TONE_GUIDANCE = {
        human: "Write in a clear, natural, conversational yet precise style.",
        code: "Optimize for technical/engineering clarity, exact constraints, and implementation rigor.",
        exec: "Optimize for executive brevity, key decisions, outcomes, and structured scannability.",
        copy: "Optimize for persuasive, engaging marketing copy with strong audience focus and clarity.",
        deep: "Optimize for deep step-by-step reasoning, explicit assumptions, edge cases, and verification.",
      };
      const toneGuidance = TONE_GUIDANCE[currentTone] || TONE_GUIDANCE.human;
      const contextBlock = activeContext.length ? `\n\n[CONTEXT RULES]\n${activeContext.join("\n")}` : "";
      const systemPrompt = `You are Prompt+ On-Device Architect. Rewrite the raw prompt into a clear, cohesive prompt in natural prose. Tone guidance (${currentTone}): ${toneGuidance} Output ONLY the finalized prompt without chatter.`;
      const userPrompt = `[RAW PROMPT]\n${rawText}${contextBlock}`;
      let resText = "";
      let firstSession = null;
      try {
        firstSession = await lm.create({ systemPrompt, temperature: 0.1, topK: 1 });
        resText = await firstSession.prompt(userPrompt);
      } catch {
        let fallbackSession = null;
        try {
          fallbackSession = await lm.create({ temperature: 0.1, topK: 1 });
          resText = await fallbackSession.prompt(`${systemPrompt}\n\n${userPrompt}`);
        } finally {
          if (fallbackSession && typeof fallbackSession.destroy === "function") fallbackSession.destroy();
        }
      } finally {
        if (firstSession && typeof firstSession.destroy === "function") firstSession.destroy();
      }
      if (resText && resText.trim().length > 20) {
        return resText.trim();
      }
      return null;
    } catch {
      return null;
    }
  }

  // ---------- Enhance Prompt ----------
  async function triggerCompilation(overrideModel) {
    if (activeCompilationId || enhanceBtn?.disabled) return;
    const rawText = input ? input.value.trim() : "";
    if (!rawText) {
      setStatus("Write a draft first, then Enhance prompt.", true);
      input?.focus();
      return;
    }
    rawPrompt = rawText;
    hideCloudError();
    retryWithAuto = false;
    if (retryCloudBtn) retryCloudBtn.textContent = "Retry";

    const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    activeCompilationId = requestId;
    if (enhanceBtn) enhanceBtn.disabled = true;
    if (btnText) btnText.textContent = "Enhancing…";
    if (cancelEnhanceBtn) cancelEnhanceBtn.hidden = false;
    setStatus(`Enhancing with ${engineLabel(currentMode)}…`);

    try {
      await flushInputSync();
      await queueWorkspaceUpdate({
        input: rawText,
        tone: currentTone,
        mode: currentMode,
        context: [...activeContext],
        ...(overrideModel ? { model: overrideModel } : {}),
        pendingRequestId: requestId,
      });
      const requestRevision = workspaceState?.revision ?? 0;

      let finalResult = "";
      let resultSource = "On-device · Local Engine";

      if (currentMode === "device") {
        const nanoText = await runOnDeviceNano(rawText);
        if (nanoText) {
          finalResult = nanoText;
          resultSource = "On-device · Gemini Nano";
        } else {
          // Device mode falls back ONLY to local deterministic engine — NEVER to cloud.
          finalResult = globalThis.PromptPlusSynthesis.synthesizeLocalPrompt(rawText, {
            tone: currentTone,
            context: activeContext,
          });
          resultSource = "On-device · Local Engine";
        }
      } else if (currentMode === "api") {
        let requestedModel = overrideModel
          || (workspaceState?.model && workspaceState.model !== "auto" ? workspaceState.model : "")
          || savedModel
          || "auto";
        if (!overrideModel && requestedModel === "auto") {
          const latestMeta = await sendMessageAsync({ action: "getApiKeyMeta" }, 2000);
          if (latestMeta?.model && latestMeta.model !== "auto") {
            savedModel = latestMeta.model;
            requestedModel = latestMeta.model;
          }
        }
        const res = await sendMessageAsync(
          {
            action: "enhancePrompt",
            text: rawText,
            mode: "api",
            tone: currentTone,
            activeContext,
            model: requestedModel,
            requestId,
            draftRevision: requestRevision,
          },
          30000
        );

        const canAccept = wsUtils
          ? wsUtils.canAcceptResult(workspaceState, requestRevision, requestId)
          : true;
        if (!canAccept) {
          return;
        }

        if (res?.success && res.data?.enhanced) {
          finalResult = res.data.enhanced;
          if (res.data.fallback) {
            const reason = res.data.fallbackReason ? `: ${res.data.fallbackReason}` : "";
            resultSource = `Local template (fallback${reason})`;
          } else if (res.data.source === "engine") {
            resultSource = "Deterministic engine";
          } else if (res.data.source === "local-template") {
            resultSource = "Local template (offline)";
          } else {
            const modelLabel = res.data.modelLabel || res.data.model;
            resultSource = modelLabel
              ? `Cloud · ${modelLabel}`
              : (res.data.provider ? `Cloud · ${res.data.provider}` : "Cloud model");
          }
        } else {
          const errorCode = res?.errorCode || res?.data?.errorCode;
          const isRetired = errorCode === "model_retired";
          const errMsg = isRetired
            ? "This model was retired. Retry with Auto or use On-device."
            : (res?.error || "Could not reach cloud model. Check your connection or API key.");
          retryWithAuto = isRetired;
          if (retryCloudBtn) retryCloudBtn.textContent = isRetired ? "Retry with Auto" : "Retry";
          await queueWorkspaceUpdate({ pendingRequestId: null, fallbackReason: errMsg });
          setStatus(errMsg, true);
          showCloudError(errMsg);
          return;
        }
      }

      const canAccept = wsUtils
        ? wsUtils.canAcceptResult(workspaceState, requestRevision, requestId)
        : true;
      if (!canAccept) {
        return;
      }
      showResult(finalResult, resultSource);
    } finally {
      if (activeCompilationId === requestId) {
        activeCompilationId = null;
        if (enhanceBtn) enhanceBtn.disabled = false;
        if (btnText) btnText.textContent = "Enhance prompt";
        if (cancelEnhanceBtn) cancelEnhanceBtn.hidden = true;
      }
    }
  }

  cancelEnhanceBtn?.addEventListener("click", () => {
    activeCompilationId = null;
    workspaceState = { ...workspaceState, pendingRequestId: null };
    if (enhanceBtn) enhanceBtn.disabled = false;
    if (btnText) btnText.textContent = "Enhance prompt";
    if (cancelEnhanceBtn) cancelEnhanceBtn.hidden = true;
    setStatus("Enhancement cancelled. Late results will be ignored.");
    void queueWorkspaceUpdate({ pendingRequestId: null });
  });

  enhanceBtn?.addEventListener("click", () => void triggerCompilation());
  retryCloudBtn?.addEventListener("click", () => {
    if (retryWithAuto) {
      savedModel = "auto";
      void sendMessageAsync({ action: "saveSettings", model: "auto" }, 3000);
      void triggerCompilation("auto");
    } else {
      void triggerCompilation();
    }
  });
  fallbackInstantBtn?.addEventListener("click", () => {
    hideCloudError();
    const rawText = input ? input.value.trim() : "";
    if (!rawText) return;
    setMode("device");
    void triggerCompilation();
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && currentView === "write") {
      if (activeCompilationId || enhanceBtn?.disabled) return;
      e.preventDefault();
      void triggerCompilation();
    }
  });

  // ---------- Copy, Save to Library, Apply, Studio ----------
  async function copyOutput() {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(output);
      return true;
    } catch {
      setStatus("Clipboard unavailable. Select the Output and copy it manually.", true);
      return false;
    }
  }

  copyBtn?.addEventListener("click", async () => {
    if (!output) return;
    if (!(await copyOutput())) return;
    if (copyBtnLabel) copyBtnLabel.textContent = "Copied";
    setStatus("Copied to clipboard.");
    setTimeout(() => { if (copyBtnLabel) copyBtnLabel.textContent = "Copy"; }, 2000);
  });

  saveLibraryBtn?.addEventListener("click", async () => {
    if (!output) return;
    const title = (rawPrompt || output).split("\n")[0].slice(0, 60) || "Saved prompt";
    const entry = {
      id: `saved-${Date.now()}`,
      title,
      original: rawPrompt,
      enhanced: output,
      tone: currentTone,
      syncState: "On this device",
      createdAt: Date.now(),
    };

    chrome.storage.local.get(SAVED_PROMPTS_KEY, async (data) => {
      const existing = Array.isArray(data?.[SAVED_PROMPTS_KEY]) ? data[SAVED_PROMPTS_KEY] : [];
      const next = [entry, ...existing].slice(0, 50);
      chrome.storage.local.set({ [SAVED_PROMPTS_KEY]: next });

      const cloudRes = await sendMessageAsync({
        action: "saveToCloudPrompt",
        originalText: rawPrompt || output,
        enhancedText: output,
        category: "Extension",
        tone: currentTone,
      }, 15000);

      let nextSyncState = "Sync failed";
      let statusMsg = "Saved on this device (cloud sync failed).";
      let isErr = true;

      if (cloudRes?.success) {
        nextSyncState = "Synced";
        statusMsg = "Saved to library and synced.";
        isErr = false;
      } else if (cloudRes?.status === 401 || /log in|sign in|unauthorized/i.test(cloudRes?.error || "")) {
        nextSyncState = "On this device";
        statusMsg = "Saved on this device.";
        isErr = false;
      }

      chrome.storage.local.get(SAVED_PROMPTS_KEY, (latestData) => {
        const latestList = Array.isArray(latestData?.[SAVED_PROMPTS_KEY]) ? latestData[SAVED_PROMPTS_KEY] : [];
        const updatedList = latestList.map((item) =>
          item && item.id === entry.id ? { ...item, syncState: nextSyncState } : item
        );
        chrome.storage.local.set({ [SAVED_PROMPTS_KEY]: updatedList });
        setStatus(statusMsg, isErr);
      });
    });
  });

  applyBtn?.addEventListener("click", () => {
    if (!output) return;
    chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];
      if (!tab?.id) {
        void copyOutput();
        return;
      }
      chrome.tabs.sendMessage(tab.id, { action: "injectEnhanced", enhanced: output }, async (r) => {
        if (chrome.runtime?.lastError || !r?.success) {
          if (!(await copyOutput())) return;
          if (applyBtnLabel) applyBtnLabel.textContent = "Copied";
          setStatus("No editable chat here, so the Output was copied instead.");
          setTimeout(() => { if (applyBtnLabel) applyBtnLabel.textContent = "Apply to chat"; }, 2500);
        } else {
          if (applyBtnLabel) applyBtnLabel.textContent = r.pendingReview ? "Review in chat" : "Inserted";
          setStatus(r.pendingReview ? "Review the changes in your chat before accepting." : "Inserted into the active chat.");
          setTimeout(() => { if (applyBtnLabel) applyBtnLabel.textContent = "Apply to chat"; }, 2000);
        }
      });
    });
  });

  function closeOpenInMenu() {
    if (openInMenu) openInMenu.hidden = true;
    if (openInBtn) openInBtn.setAttribute("aria-expanded", "false");
  }

  openInBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!openInMenu) return;
    const nextOpen = openInMenu.hidden;
    openInMenu.hidden = !nextOpen;
    openInBtn.setAttribute("aria-expanded", String(nextOpen));
  });

  openInMenu?.addEventListener("click", async (e) => {
    const item = e.target.closest(".open-in-item");
    if (!item) return;
    const destKey = item.getAttribute("data-dest");
    closeOpenInMenu();
    if (destKey === "studio") {
      chrome.runtime.sendMessage({
        action: "openInWebStudio",
        prompt: output || (input ? input.value.trim() : ""),
        tone: currentTone,
      });
      return;
    }
    const dest = OPEN_IN_DESTINATIONS[destKey];
    if (!dest) return;
    if (output) {
      await copyOutput();
    }
    if (chrome.tabs?.create) {
      chrome.tabs.create({ url: dest.url });
    } else {
      window.open(dest.url, "_blank", "noopener");
    }
    setStatus(`Copied output and opened ${dest.label}.`);
  });

  document.addEventListener("click", (e) => {
    if (openInMenu && !openInMenu.hidden && !openInMenu.contains(e.target) && e.target !== openInBtn) {
      closeOpenInMenu();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeOpenInMenu();
  });

  studioLink?.addEventListener("click", (e) => {
    e.preventDefault();
    chrome.runtime.sendMessage({
      action: "openInWebStudio",
      prompt: output || (input ? input.value.trim() : ""),
      tone: currentTone,
    });
  });

  // ---------- Library View ----------
  function setLibraryFilter(filter) {
    libraryFilter = filter;
    if (libFilterSaved) {
      libFilterSaved.classList.toggle("active", filter === "saved");
      libFilterSaved.setAttribute("aria-pressed", String(filter === "saved"));
    }
    if (libFilterTemplates) {
      libFilterTemplates.classList.toggle("active", filter === "templates");
      libFilterTemplates.setAttribute("aria-pressed", String(filter === "templates"));
    }
    renderLibrary();
  }

  libFilterSaved?.addEventListener("click", () => setLibraryFilter("saved"));
  libFilterTemplates?.addEventListener("click", () => setLibraryFilter("templates"));
  librarySearch?.addEventListener("input", () => renderLibrary());

  async function usePromptInWrite(text, tone) {
    if (input) {
      input.value = text;
      updateMetrics();
    }
    if (tone) setTone(tone, false);
    await queueWorkspaceUpdate({
      input: text,
      tone: tone || currentTone,
      pendingRequestId: null,
    });
    switchView("write");
    input?.focus();
  }

  function normalizeSyncState(rawState) {
    if (rawState === "Synced" || rawState === "Synced to cloud library" || rawState === "Cloud library") {
      return "Synced";
    }
    if (rawState === "Sync failed") {
      return "Sync failed";
    }
    return "On this device";
  }

  function syncBadgeClass(syncLabel) {
    if (syncLabel === "Synced") return "badge-synced";
    if (syncLabel === "Sync failed") return "badge-failed";
    return "badge-device";
  }

  function renderLibrary() {
    if (!libraryList) return;
    const query = (librarySearch?.value || "").trim().toLowerCase();

    if (libraryFilter === "templates") {
      const items = BUILTIN_TEMPLATES.filter((t) =>
        !query || t.title.toLowerCase().includes(query) || t.body.toLowerCase().includes(query)
      );
      if (!items.length) {
        libraryList.innerHTML = `<div class="empty-state">No matching templates.</div>`;
        return;
      }
      const list = document.createElement("div");
      list.className = "list-rows";
      items.forEach((tpl) => {
        const row = document.createElement("div");
        row.className = "list-row";
        row.innerHTML = `
          <div class="list-row-header">
            <span class="list-row-title"></span>
            <span class="list-row-badge">Template</span>
          </div>
          <p class="list-row-preview"></p>
          <div class="inline-actions"><button type="button" class="mini-btn primary">Use in Write</button></div>
        `;
        row.querySelector(".list-row-title").textContent = tpl.title;
        row.querySelector(".list-row-preview").textContent = tpl.body;
        row.querySelector("button").addEventListener("click", () => usePromptInWrite(tpl.body, tpl.tone));
        list.appendChild(row);
      });
      libraryList.innerHTML = "";
      libraryList.appendChild(list);
      return;
    }

    chrome.storage.local.get([SAVED_PROMPTS_KEY, "pp_web_session"], (data) => {
      const localSaved = Array.isArray(data?.[SAVED_PROMPTS_KEY]) ? data[SAVED_PROMPTS_KEY] : [];
      const cloudSaved = Array.isArray(data?.pp_web_session?.savedBlocks)
        ? data.pp_web_session.savedBlocks.map((b) => ({
            id: b.id || `cloud-${Math.random()}`,
            title: b.title || (b.content || "").slice(0, 60) || "Cloud prompt",
            enhanced: b.content || b.enhancedText || "",
            tone: b.tone || "human",
            syncState: "Cloud library",
            isCloud: true,
          }))
        : [];
      const combined = [...localSaved, ...cloudSaved].filter((item) => {
        if (!query) return true;
        return (item.title || "").toLowerCase().includes(query) || (item.enhanced || "").toLowerCase().includes(query);
      });

      if (!combined.length) {
        libraryList.innerHTML = `<div class="empty-state">No saved prompts yet.</div>`;
        return;
      }

      const list = document.createElement("div");
      list.className = "list-rows";
      combined.forEach((item) => {
        const syncLabel = normalizeSyncState(item.syncState);
        const row = document.createElement("div");
        row.className = "list-row";
        row.innerHTML = `
          <div class="list-row-header">
            <span class="list-row-title"></span>
            <span class="list-row-badge ${syncBadgeClass(syncLabel)}"></span>
          </div>
          <p class="list-row-preview"></p>
          <div class="inline-actions">
            <button type="button" class="mini-btn primary use-btn">Use in Write</button>
            ${!item.isCloud && syncLabel !== "Synced" ? `<button type="button" class="mini-btn retry-sync-btn">Retry sync</button>` : ""}
            ${item.isCloud ? "" : `<button type="button" class="mini-btn danger del-btn">Delete</button>`}
          </div>
        `;
        row.querySelector(".list-row-title").textContent = item.title || "Saved prompt";
        row.querySelector(".list-row-badge").textContent = syncLabel;
        row.querySelector(".list-row-preview").textContent = item.enhanced || item.original || "";
        row.querySelector(".use-btn").addEventListener("click", () => void usePromptInWrite(item.enhanced || item.original || "", item.tone));
        const retryBtn = row.querySelector(".retry-sync-btn");
        if (retryBtn) {
          retryBtn.addEventListener("click", async () => {
            retryBtn.disabled = true;
            retryBtn.textContent = "Syncing…";
            const cloudRes = await sendMessageAsync({
              action: "saveToCloudPrompt",
              originalText: item.original || item.enhanced || "",
              enhancedText: item.enhanced || item.original || "",
              category: "Extension",
              tone: item.tone || "human",
            }, 15000);
            const nextStatus = cloudRes?.success ? "Synced" : "Sync failed";
            const updated = localSaved.map((s) => (s.id === item.id ? { ...s, syncState: nextStatus } : s));
            chrome.storage.local.set({ [SAVED_PROMPTS_KEY]: updated }, renderLibrary);
          });
        }
        const delBtn = row.querySelector(".del-btn");
        if (delBtn) {
          delBtn.addEventListener("click", () => {
            const remaining = localSaved.filter((s) => s.id !== item.id);
            chrome.storage.local.set({ [SAVED_PROMPTS_KEY]: remaining }, renderLibrary);
          });
        }
        list.appendChild(row);
      });
      libraryList.innerHTML = "";
      libraryList.appendChild(list);
    });
  }

  // ---------- History View ----------
  function appendHistory(entry) {
    try {
      chrome.storage.local.get(HISTORY_KEY, (data) => {
        const existing = Array.isArray(data?.[HISTORY_KEY]) ? data[HISTORY_KEY] : [];
        const next = [entry, ...existing].slice(0, 30);
        chrome.storage.local.set({ [HISTORY_KEY]: next });
      });
    } catch {}
  }

  function formatAbsoluteTimestamp(ts) {
    if (!ts || !Number.isFinite(ts)) return "Previous session (date unknown)";
    return new Date(ts).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function renderHistory() {
    if (!historyList) return;
    chrome.storage.local.get([HISTORY_KEY, "pp_web_session"], (data) => {
      const localHistory = Array.isArray(data?.[HISTORY_KEY]) ? data[HISTORY_KEY] : [];
      const webHistory = Array.isArray(data?.pp_web_session?.recentPrompts)
        ? data.pp_web_session.recentPrompts.map((p) => ({
            id: p.id || `web-${Math.random()}`,
            original: p.originalText || "",
            result: p.enhancedText || "",
            enhanced: p.enhancedText || "",
            source: "Cloud history",
            tone: p.tone || "human",
            createdAt: p.createdAt ? new Date(p.createdAt).getTime() : null,
          }))
        : [];
      const combined = [...localHistory, ...webHistory];
      if (!combined.length) {
        historyList.innerHTML = `<div class="empty-state">Your enhanced prompts will appear here.</div>`;
        return;
      }
      const list = document.createElement("div");
      list.className = "list-rows";
      combined.forEach((item) => {
        const resultText = item.result || item.enhanced || "";
        const originalText = item.original || "";
        const row = document.createElement("div");
        row.className = "list-row";
        row.innerHTML = `
          <div class="list-row-header">
            <span class="list-row-badge"></span>
            <span class="list-row-meta"></span>
          </div>
          <div class="history-field">
            <span class="history-field-label">Original</span>
            <span class="history-field-text history-original-text"></span>
          </div>
          <div class="history-field">
            <span class="history-field-label">Result</span>
            <span class="history-field-text history-result-text"></span>
          </div>
          <div class="inline-actions">
            <button type="button" class="mini-btn primary restore-history-btn">Restore as draft</button>
          </div>
        `;
        row.querySelector(".list-row-badge").textContent = item.source || "Enhanced";
        row.querySelector(".list-row-meta").textContent = formatAbsoluteTimestamp(item.createdAt);
        row.querySelector(".history-original-text").textContent = originalText || "(Original prompt unavailable)";
        row.querySelector(".history-result-text").textContent = resultText || "(No result recorded)";
        row.querySelector(".restore-history-btn").addEventListener("click", async () => {
          const nextInput = originalText || resultText;
          if (input) {
            input.value = nextInput;
            updateMetrics();
          }
          if (item.tone) setTone(item.tone, false);
          if (item.mode) setMode(item.mode === "api" ? "api" : "device", false);
          await queueWorkspaceUpdate({
            input: nextInput,
            tone: item.tone || currentTone,
            mode: item.mode === "api" ? "api" : "device",
            result: resultText,
            resultSource: item.source || "Restored from history",
            pendingRequestId: null,
          });
          if (resultText) {
            showResult(resultText, item.source || "Restored from history", false, false);
          }
          switchView("write");
        });
        list.appendChild(row);
      });
      historyList.innerHTML = "";
      historyList.appendChild(list);
    });
  }

  clearHistoryBtn?.addEventListener("click", () => {
    chrome.storage.local.set({ [HISTORY_KEY]: [] }, renderHistory);
  });

  // ---------- Settings View ----------
  async function refreshSettings() {
    const authRes = await sendMessageAsync({ action: "syncAuth" }, 6000);
    if (settingsAccountVal) {
      settingsAccountVal.textContent = authRes?.authenticated
        ? (authRes.user?.email || authRes.user?.name || "Signed in")
        : "Not signed in";
    }

    const healthRes = await sendMessageAsync({ action: "getHealthStatus" }, 5000);
    const status = healthRes?.health?.status;
    connectionLabel = status === "connected"
      ? "Connected"
      : status === "degraded"
        ? "Degraded"
        : status === "offline"
          ? "Offline"
          : "Not checked";
    updateHeaderMeta();
    if (settingsHealthVal) {
      const latency = typeof healthRes?.health?.latencyMs === "number"
        ? ` (${healthRes.health.latencyMs}ms)`
        : "";
      settingsHealthVal.textContent = `${connectionLabel}${latency}`;
    }

    const keyMeta = await sendMessageAsync({ action: "getApiKeyMeta" }, 3000);
    if (keyMeta?.model) {
      savedModel = keyMeta.model;
    }
    if (settingsKeyVal) {
      if (keyMeta?.hasKey) {
        const provider = keyMeta.provider ? `${keyMeta.provider} ` : "";
        const masked = keyMeta.maskedKey || (keyMeta.last4 ? `••••${keyMeta.last4}` : "Saved");
        settingsKeyVal.textContent = `${provider}${masked}`;
      } else {
        settingsKeyVal.textContent = "No API key saved";
      }
    }
  }

  settingsSyncBtn?.addEventListener("click", () => {
    if (settingsAccountVal) settingsAccountVal.textContent = "Syncing…";
    void refreshSettings();
  });

  // ---------- Initial Load ----------
  updateMetrics();
  void hydrateWorkspaceState();
  void refreshTokenAndChatContext();
  void refreshSettings();
});
