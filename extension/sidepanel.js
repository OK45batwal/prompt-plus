/**
 * Prompt+ Architect AI — Side Panel Workspace.
 * Full workspace: Write, Library, History, Context rules, and Settings.
 * Reuses background worker routing (enhancePrompt, saveToCloudPrompt, syncAuth, getApiKeyMeta, getTokenState).
 */
document.addEventListener("DOMContentLoaded", () => {
  const POPUP_DRAFT_KEY = "pp_popup_draft";
  const PANEL_DRAFT_KEY = "pp_panel_draft";
  const SAVED_PROMPTS_KEY = "pp_saved_prompts_v1";
  const HISTORY_KEY = "pp_prompt_history_v1";
  const CONTEXT_KEY = "pp_chat_context_v1";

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

  const contextDisclosureBtn = document.getElementById("context-disclosure-btn");
  const contextDisclosureBody = document.getElementById("context-disclosure-body");
  const contextCountLabel = document.getElementById("context-count-label");
  const contextRulesList = document.getElementById("context-rules-list");

  const enhanceBtn = document.getElementById("enhance-btn");
  const btnText = document.getElementById("btn-text");
  const statusEl = document.getElementById("status");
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

  let currentView = "write";
  let currentMode = "algo";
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
    if (mode === "device") return "Device";
    if (mode === "api") return "Cloud";
    return "Instant";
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

  // ---------- Draft Persistence ----------
  function savePanelDraft() {
    try {
      const draft = {
        input: input ? input.value : "",
        tone: currentTone,
        mode: currentMode,
        context: activeContext,
        output: output || "",
        source: currentSource || "",
        updatedAt: Date.now(),
      };
      chrome.storage.local.set({ [PANEL_DRAFT_KEY]: draft });
    } catch {}
  }

  function restoreDraft() {
    try {
      chrome.storage.local.get([PANEL_DRAFT_KEY, POPUP_DRAFT_KEY], (data) => {
        const panelDraft = data?.[PANEL_DRAFT_KEY];
        const popupDraft = data?.[POPUP_DRAFT_KEY];
        // Prefer whichever has a newer updatedAt; if panelDraft lacks updatedAt, prefer popupDraft handoff.
        const draft =
          popupDraft && (!panelDraft || (popupDraft.updatedAt || 1) >= (panelDraft.updatedAt || 0))
            ? popupDraft
            : (panelDraft || popupDraft);
        if (!draft) return;
        if (draft.mode && ["algo", "device", "api"].includes(draft.mode)) {
          setMode(draft.mode, false);
        }
        if (draft.tone) {
          setTone(draft.tone, false);
        }
        if (Array.isArray(draft.context)) {
          activeContext = draft.context.filter((t) => typeof t === "string");
          renderContextRules();
        }
        if (draft.input && input) {
          input.value = draft.input;
          updateMetrics();
        }
        const resumed = draft.output || draft.result;
        if (resumed) showResult(resumed, draft.source || "Restored draft", false);
      });
    } catch {}
  }

  function updateMetrics() {
    const raw = input ? input.value : "";
    if (charCount) charCount.textContent = `${raw.length} char${raw.length === 1 ? "" : "s"}`;
    if (tokenEstimate) tokenEstimate.textContent = `~${countTokens(raw)} tokens`;
  }

  input?.addEventListener("input", () => {
    updateMetrics();
    savePanelDraft();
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

  function setMode(mode, persist = true) {
    currentMode = ["algo", "device", "api"].includes(mode) ? mode : "algo";
    [
      [document.getElementById("mode-algo"), "algo"],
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

  document.getElementById("mode-algo")?.addEventListener("click", () => setMode("algo"));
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
        savePanelDraft();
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
      if (destinationLabel) destinationLabel.textContent = "Active tab: No chat detected";
      if (chatUsageSummary) chatUsageSummary.textContent = "Chat usage";
      if (chatUsageNote) chatUsageNote.textContent = "Open a supported AI chat to view visible message usage.";
      if (applyBtnLabel) applyBtnLabel.textContent = "Apply to chat";
      return;
    }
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
    }
  });

  useChatDraftBtn?.addEventListener("click", () => {
    chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];
      if (!tab?.id) return;
      chrome.tabs.sendMessage(tab.id, { action: "getChatContext" }, (res) => {
        if (chrome.runtime?.lastError || !res?.ok) {
          setStatus("No chat draft available on this tab.", true);
          return;
        }
        const draftText = res.draft || "";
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
        if (chrome.runtime?.lastError || !res?.ok) {
          setStatus(res?.reason || "Could not save chat context on this tab.", true);
          return;
        }
        if (insertSavedCtxBtn) insertSavedCtxBtn.disabled = false;
        setStatus(`Saved ${res.ctx.turns.length} visible messages from ${res.ctx.platformName}.`);
      });
    });
  });

  insertSavedCtxBtn?.addEventListener("click", () => {
    chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];
      if (!tab?.id) return;
      chrome.tabs.sendMessage(tab.id, { action: "insertSavedContext" }, (res) => {
        if (chrome.runtime?.lastError || !res?.ok) {
          setStatus(res?.reason || "Could not open context review on this tab.", true);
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
  }

  outputBody?.addEventListener("input", () => {
    output = outputBody.innerText || "";
    const editedLabel = currentSource.includes("Edited locally") ? currentSource : `${currentSource} · Edited locally`;
    setStatus(editedLabel);
    updateDiffAndButtons();
    savePanelDraft();
  });

  function showResult(text, source, recordHistory = true) {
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
    savePanelDraft();
    if (recordHistory && rawPrompt && output) {
      appendHistory({
        id: `hist-${Date.now()}`,
        original: rawPrompt,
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

      const contextBlock = activeContext.length ? `\n\n[CONTEXT RULES]\n${activeContext.join("\n")}` : "";
      const systemPrompt = "You are Prompt+ On-Device Architect. Rewrite the raw prompt into a clear, cohesive prompt in natural prose. Output ONLY the finalized prompt without chatter.";
      const userPrompt = `[RAW PROMPT]\n${rawText}${contextBlock}`;
      let session = null;
      let resText = "";
      try {
        session = await lm.create({ systemPrompt, temperature: 0.1, topK: 1 });
        resText = await session.prompt(userPrompt);
      } catch {
        session = await lm.create({ temperature: 0.1, topK: 1 });
        resText = await session.prompt(`${systemPrompt}\n\n${userPrompt}`);
      }
      if (session && typeof session.destroy === "function") session.destroy();
      if (resText && resText.trim().length > 20) {
        return resText.trim();
      }
      return null;
    } catch {
      return null;
    }
  }

  // ---------- Enhance Prompt ----------
  async function triggerCompilation() {
    const rawText = input ? input.value.trim() : "";
    if (!rawText) {
      setStatus("Write a draft first, then Enhance prompt.", true);
      input?.focus();
      return;
    }
    rawPrompt = rawText;
    hideCloudError();
    if (enhanceBtn) enhanceBtn.disabled = true;
    if (btnText) btnText.textContent = "Enhancing…";
    setStatus(`Enhancing with ${engineLabel(currentMode)}…`);

    let finalResult = "";
    let resultSource = "Local Engine (offline)";

    if (currentMode === "algo") {
      const res = await sendMessageAsync(
        {
          action: "enhancePrompt",
          mode: "algo",
          text: rawText,
          tone: currentTone,
          activeContext,
        },
        15000
      );
      if (res?.success && res.data?.enhanced) {
        finalResult = res.data.enhanced;
        resultSource = "Prompt+ Engine";
      } else {
        finalResult = globalThis.PromptPlusSynthesis.synthesizeLocalPrompt(rawText, {
          tone: currentTone,
          context: activeContext,
        });
        resultSource = "Local Engine (offline)";
      }
    } else if (currentMode === "device") {
      const nanoText = await runOnDeviceNano(rawText);
      if (nanoText) {
        finalResult = nanoText;
        resultSource = "On-device model (Gemini Nano)";
      } else {
        // Device mode falls back ONLY to local deterministic template — NEVER to cloud.
        finalResult = globalThis.PromptPlusSynthesis.synthesizeLocalPrompt(rawText, {
          tone: currentTone,
          context: activeContext,
        });
        resultSource = "Local template (on-device unavailable)";
      }
    } else if (currentMode === "api") {
      const res = await sendMessageAsync(
        {
          action: "enhancePrompt",
          text: rawText,
          mode: "api",
          tone: currentTone,
          activeContext,
        },
        30000
      );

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
          resultSource = res.data.provider ? `Cloud model (${res.data.provider})` : "Cloud model";
        }
      } else {
        if (enhanceBtn) enhanceBtn.disabled = false;
        if (btnText) btnText.textContent = "Enhance prompt";
        const errMsg = res?.error || "Could not reach cloud model. Check your connection or API key.";
        setStatus(errMsg, true);
        showCloudError(errMsg);
        return;
      }
    }

    if (enhanceBtn) enhanceBtn.disabled = false;
    if (btnText) btnText.textContent = "Enhance prompt";
    showResult(finalResult, resultSource);
  }

  enhanceBtn?.addEventListener("click", triggerCompilation);
  retryCloudBtn?.addEventListener("click", triggerCompilation);
  fallbackInstantBtn?.addEventListener("click", () => {
    hideCloudError();
    const rawText = input ? input.value.trim() : "";
    if (!rawText) return;
    const localText = globalThis.PromptPlusSynthesis.synthesizeLocalPrompt(rawText, {
      tone: currentTone,
      context: activeContext,
    });
    showResult(localText, "Local Engine (offline)");
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && currentView === "write") {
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

      if (cloudRes?.success) {
        entry.syncState = "Synced to cloud library";
        chrome.storage.local.set({ [SAVED_PROMPTS_KEY]: next });
        setStatus("Saved to library and synced to cloud.");
      } else {
        entry.syncState = "On this device (cloud sync skipped)";
        chrome.storage.local.set({ [SAVED_PROMPTS_KEY]: next });
        setStatus("Saved on this device.");
      }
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

  function usePromptInWrite(text, tone) {
    if (input) {
      input.value = text;
      updateMetrics();
    }
    if (tone) setTone(tone, false);
    savePanelDraft();
    switchView("write");
    input?.focus();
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
        const row = document.createElement("div");
        row.className = "list-row";
        row.innerHTML = `
          <div class="list-row-header">
            <span class="list-row-title"></span>
            <span class="list-row-badge"></span>
          </div>
          <p class="list-row-preview"></p>
          <div class="inline-actions">
            <button type="button" class="mini-btn primary use-btn">Use in Write</button>
            ${item.isCloud ? "" : `<button type="button" class="mini-btn danger del-btn">Delete</button>`}
          </div>
        `;
        row.querySelector(".list-row-title").textContent = item.title || "Saved prompt";
        row.querySelector(".list-row-badge").textContent = item.syncState || "On this device";
        row.querySelector(".list-row-preview").textContent = item.enhanced || item.original || "";
        row.querySelector(".use-btn").addEventListener("click", () => usePromptInWrite(item.enhanced || item.original || "", item.tone));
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

  function renderHistory() {
    if (!historyList) return;
    chrome.storage.local.get([HISTORY_KEY, "pp_web_session"], (data) => {
      const localHistory = Array.isArray(data?.[HISTORY_KEY]) ? data[HISTORY_KEY] : [];
      const webHistory = Array.isArray(data?.pp_web_session?.recentPrompts)
        ? data.pp_web_session.recentPrompts.map((p) => ({
            id: p.id || `web-${Math.random()}`,
            original: p.originalText || "",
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
        const row = document.createElement("div");
        row.className = "list-row";
        row.innerHTML = `
          <div class="list-row-header">
            <span class="list-row-badge"></span>
            <span class="list-row-meta"></span>
          </div>
          <p class="list-row-preview"></p>
          <div class="inline-actions">
            <button type="button" class="mini-btn primary">Restore as draft</button>
          </div>
        `;
        row.querySelector(".list-row-badge").textContent = item.source || "Enhanced";
        row.querySelector(".list-row-meta").textContent = item.createdAt
          ? new Date(item.createdAt).toLocaleString()
          : "Previous session";
        row.querySelector(".list-row-preview").textContent = item.enhanced || item.original || "";
        row.querySelector("button").addEventListener("click", () => {
          if (input) {
            input.value = item.original || item.enhanced || "";
            updateMetrics();
          }
          if (item.tone) setTone(item.tone, false);
          if (item.enhanced) showResult(item.enhanced, item.source || "Restored from history", false);
          savePanelDraft();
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
    connectionLabel = status === "online" ? "Connected" : status === "offline" ? "Offline" : "Not checked";
    updateHeaderMeta();
    if (settingsHealthVal) {
      const latency = healthRes?.health?.latency ? ` (${healthRes.health.latency}ms)` : "";
      settingsHealthVal.textContent = `${connectionLabel}${latency}`;
    }

    const keyMeta = await sendMessageAsync({ action: "getApiKeyMeta" }, 3000);
    if (settingsKeyVal) {
      if (keyMeta?.hasKey) {
        const provider = keyMeta.provider ? `${keyMeta.provider} ` : "";
        settingsKeyVal.textContent = `${provider}${keyMeta.maskedKey || "Saved"}`;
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
  restoreDraft();
  void refreshTokenAndChatContext();
  void refreshSettings();
});
