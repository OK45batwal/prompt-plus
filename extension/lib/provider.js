/**
 * Prompt+ Provider Detection & Key Masking Utilities
 * Shared across extension service worker, popup, sidepanel, and Vitest tests.
 */
(function (global) {
  "use strict";

  const SUPPORTED_PROVIDERS = ["openai", "anthropic", "google", "openrouter", "nvidia"];

  /**
   * Detect LLM provider from an API key prefix.
   * @param {string} key
   * @returns {"openai" | "anthropic" | "google" | "openrouter" | "nvidia" | null}
   */
  function detectProvider(key) {
    if (!key || typeof key !== "string") return null;
    const trimmed = key.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith("sk-ant-")) return "anthropic";
    if (trimmed.startsWith("sk-or-")) return "openrouter";
    if (trimmed.startsWith("nvapi-")) return "nvidia";
    if (trimmed.startsWith("AIza")) return "google";
    if (trimmed.startsWith("sk-")) return "openai";
    return null;
  }

  /**
   * Return the last 4 characters of a key for safe display, or "" if empty.
   * Never exposes the full key.
   * @param {string} key
   * @returns {string}
   */
  function maskKeyLast4(key) {
    if (!key || typeof key !== "string") return "";
    const trimmed = key.trim();
    if (!trimmed) return "";
    return trimmed.length <= 4 ? trimmed : trimmed.slice(-4);
  }

  const PromptPlusProvider = {
    SUPPORTED_PROVIDERS,
    detectProvider,
    maskKeyLast4,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = PromptPlusProvider;
  } else {
    global.PromptPlusProvider = PromptPlusProvider;
  }
})(typeof window !== "undefined" ? window : globalThis);
