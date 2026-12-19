/**
 * Prompt+ Shared Workspace State Schema, Revision Arbitration & Legacy Migration
 * Shared across extension service worker, popup, sidepanel, and Vitest tests.
 */
(function (global) {
  "use strict";

  const SCHEMA_VERSION = 1;
  const VALID_MODES = ["algo", "device", "api"];

  function generateId(prefix) {
    const p = prefix || "draft";
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `${p}_${crypto.randomUUID()}`;
    }
    return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function normalizeContext(context) {
    if (!Array.isArray(context)) return [];
    return context.filter((item) => typeof item === "string" && item.trim().length > 0);
  }

  function normalizeModel(model) {
    if (typeof model !== "string") return "auto";
    const trimmed = model.trim();
    return trimmed || "auto";
  }

  function normalizeMode(mode) {
    return VALID_MODES.includes(mode) ? mode : "algo";
  }

  /**
   * Create a fresh v1 workspace state object.
   * @param {object} [overrides]
   * @returns {object}
   */
  function createEmptyState(overrides) {
    const src = overrides && typeof overrides === "object" ? overrides : {};
    return {
      version: SCHEMA_VERSION,
      draftId: typeof src.draftId === "string" && src.draftId.trim() ? src.draftId.trim() : generateId("draft"),
      revision: Number.isInteger(src.revision) && src.revision >= 0 ? src.revision : 0,
      updatedAt: typeof src.updatedAt === "number" && Number.isFinite(src.updatedAt) ? src.updatedAt : null,
      input: typeof src.input === "string" ? src.input : "",
      tone: typeof src.tone === "string" && src.tone.trim() ? src.tone.trim() : "code",
      context: normalizeContext(src.context),
      mode: normalizeMode(src.mode),
      provider: typeof src.provider === "string" && src.provider.trim() ? src.provider.trim() : null,
      model: normalizeModel(src.model),
      result: typeof src.result === "string" ? src.result : "",
      resultRevision: Number.isInteger(src.resultRevision) && src.resultRevision >= 0 ? src.resultRevision : null,
      resultSource: typeof src.resultSource === "string" ? src.resultSource : "",
      fallbackReason: typeof src.fallbackReason === "string" ? src.fallbackReason : "",
      pendingRequestId: typeof src.pendingRequestId === "string" && src.pendingRequestId.trim() ? src.pendingRequestId.trim() : null,
      handoffSource: typeof src.handoffSource === "string" && src.handoffSource.trim() ? src.handoffSource.trim() : null,
    };
  }

  /**
   * Normalize any partial/unknown state object into a valid v1 workspace state.
   * @param {object} state
   * @returns {object}
   */
  function normalizeState(state) {
    if (!state || typeof state !== "object") {
      return createEmptyState();
    }
    return createEmptyState(state);
  }

  /**
   * Apply a patch and increment the revision monotonically.
   * @param {object} state
   * @param {object} [patch]
   * @returns {object}
   */
  function bumpRevision(state, patch) {
    const base = normalizeState(state);
    const p = patch && typeof patch === "object" ? patch : {};
    const nextRevision = (Number.isInteger(base.revision) && base.revision >= 0 ? base.revision : 0) + 1;
    const nextUpdatedAt = typeof p.updatedAt === "number" && Number.isFinite(p.updatedAt) ? p.updatedAt : Date.now();

    return createEmptyState({
      ...base,
      ...p,
      version: SCHEMA_VERSION,
      draftId: typeof p.draftId === "string" && p.draftId.trim() ? p.draftId.trim() : base.draftId,
      revision: nextRevision,
      updatedAt: nextUpdatedAt,
      context: p.context !== undefined ? normalizeContext(p.context) : [...base.context],
      mode: p.mode !== undefined ? normalizeMode(p.mode) : base.mode,
      model: p.model !== undefined ? normalizeModel(p.model) : base.model,
    });
  }

  /**
   * Determine whether an incoming update can be applied on top of current state.
   * Rejects stale revision writes instead of unconditional last-write-wins.
   * @param {object|null|undefined} current
   * @param {object|null|undefined} incoming
   * @returns {boolean}
   */
  function canApplyUpdate(current, incoming) {
    if (!incoming || typeof incoming !== "object") return false;
    if (!current || typeof current !== "object") return true;

    const currentRev = Number.isInteger(current.revision) && current.revision >= 0 ? current.revision : 0;

    if (Number.isInteger(incoming.baseRevision)) {
      return incoming.baseRevision === currentRev;
    }

    if (Number.isInteger(incoming.revision)) {
      if (currentRev === 0 && current.updatedAt === null) {
        return incoming.revision >= 0;
      }
      return incoming.revision > currentRev;
    }

    return false;
  }

  /**
   * Prevent late, cancelled, or stale cloud/engine results from overwriting an edited draft.
   * @param {object|null|undefined} current
   * @param {number} resultRevision
   * @param {string|null|undefined} requestId
   * @returns {boolean}
   */
  function canAcceptResult(current, resultRevision, requestId) {
    if (!current || typeof current !== "object") return false;
    if (!Number.isInteger(resultRevision) || resultRevision < 0) return false;

    const currentRev = Number.isInteger(current.revision) && current.revision >= 0 ? current.revision : 0;
    if (resultRevision !== currentRev) return false;

    const pendingId = typeof current.pendingRequestId === "string" && current.pendingRequestId.trim()
      ? current.pendingRequestId.trim()
      : null;
    const incomingId = typeof requestId === "string" && requestId.trim() ? requestId.trim() : null;

    if (pendingId) {
      return incomingId === pendingId;
    }
    if (incomingId) {
      // Request was cancelled or already settled (pendingRequestId is null).
      return false;
    }
    return true;
  }

  function hasLegacyContent(draft) {
    if (!draft || typeof draft !== "object") return false;
    const input = typeof draft.input === "string" ? draft.input.trim() : "";
    const result = typeof draft.result === "string"
      ? draft.result.trim()
      : (typeof draft.output === "string" ? draft.output.trim() : "");
    return input.length > 0 || result.length > 0;
  }

  function normalizeLegacyDraft(draft, sourceName) {
    const rawResult = typeof draft.result === "string"
      ? draft.result
      : (typeof draft.output === "string" ? draft.output : "");
    const updatedAt = typeof draft.updatedAt === "number" && Number.isFinite(draft.updatedAt)
      ? draft.updatedAt
      : null;

    return createEmptyState({
      revision: 1,
      updatedAt,
      input: typeof draft.input === "string" ? draft.input : "",
      tone: typeof draft.tone === "string" && draft.tone.trim() ? draft.tone.trim() : "code",
      context: normalizeContext(draft.context),
      mode: normalizeMode(draft.mode),
      provider: typeof draft.provider === "string" && draft.provider.trim() ? draft.provider.trim() : null,
      model: normalizeModel(draft.model),
      result: rawResult,
      resultRevision: rawResult ? 1 : null,
      resultSource: typeof draft.source === "string" ? draft.source : "",
      fallbackReason: typeof draft.fallbackReason === "string" ? draft.fallbackReason : "",
      pendingRequestId: null,
      handoffSource: sourceName,
    });
  }

  /**
   * Migrate legacy `pp_popup_draft` and `pp_panel_draft` records into v1 state.
   * Preserves both drafts in `recoverable` when their relative order cannot be established.
   * @param {object|null|undefined} popupDraft
   * @param {object|null|undefined} panelDraft
   * @returns {{ state: object, conflict: boolean, recoverable: Array<{ source: string, draft: object }> }}
   */
  function migrateLegacyDrafts(popupDraft, panelDraft) {
    const hasPopup = hasLegacyContent(popupDraft);
    const hasPanel = hasLegacyContent(panelDraft);

    if (!hasPopup && !hasPanel) {
      return {
        state: createEmptyState(),
        conflict: false,
        recoverable: [],
      };
    }

    if (hasPopup && !hasPanel) {
      return {
        state: normalizeLegacyDraft(popupDraft, "legacy-popup"),
        conflict: false,
        recoverable: [],
      };
    }

    if (!hasPopup && hasPanel) {
      return {
        state: normalizeLegacyDraft(panelDraft, "legacy-panel"),
        conflict: false,
        recoverable: [],
      };
    }

    const normPopup = normalizeLegacyDraft(popupDraft, "legacy-popup");
    const normPanel = normalizeLegacyDraft(panelDraft, "legacy-panel");

    if (normPopup.input === normPanel.input && normPopup.result === normPanel.result) {
      return {
        state: createEmptyState({
          ...normPanel,
          handoffSource: "legacy-merged",
        }),
        conflict: false,
        recoverable: [],
      };
    }

    const popupTs = normPopup.updatedAt;
    const panelTs = normPanel.updatedAt;
    if (popupTs !== null && panelTs !== null && popupTs !== panelTs) {
      const winner = popupTs > panelTs ? normPopup : normPanel;
      const runnerUp = popupTs > panelTs
        ? { source: "panel", draft: normPanel }
        : { source: "popup", draft: normPopup };
      return {
        state: winner,
        conflict: false,
        recoverable: [runnerUp],
      };
    }

    return {
      state: createEmptyState({
        ...normPopup,
        handoffSource: "legacy-conflict",
      }),
      conflict: true,
      recoverable: [
        { source: "popup", draft: normPopup },
        { source: "panel", draft: normPanel },
      ],
    };
  }

  const PromptPlusWorkspaceState = {
    SCHEMA_VERSION,
    createEmptyState,
    normalizeState,
    bumpRevision,
    canApplyUpdate,
    canAcceptResult,
    migrateLegacyDrafts,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = PromptPlusWorkspaceState;
  } else {
    global.PromptPlusWorkspaceState = PromptPlusWorkspaceState;
  }
})(typeof window !== "undefined" ? window : globalThis);
