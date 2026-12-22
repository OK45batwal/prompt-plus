/**
 * Prompt+ Claude Adapter with Real-Time Conversation & Sub-Model Token Scraper
 */
(function (global) {
  "use strict";

  const INPUT_SELECTOR =
    "div[contenteditable='true'].ProseMirror, fieldset div[contenteditable='true'], div[contenteditable='true'][role='textbox'], main textarea, fieldset textarea";

  function findPromptInput(selector) {
    const all = document.querySelectorAll(selector);
    if (all && all.length > 0) {
      for (let i = 0; i < all.length; i++) {
        const el = all[i];
        const rects = typeof el.getClientRects === "function" ? el.getClientRects() : null;
        if ((el.offsetParent !== null && el.offsetParent !== undefined) || (rects && rects.length > 0)) {
          return el;
        }
      }
      return all[0];
    }
    return document.querySelector(selector);
  }

  function dedupeTopLevel(nodes) {
    const arr = Array.from(nodes || []);
    const set = new Set(arr);
    return arr.filter((el) => {
      let p = el.parentElement;
      while (p) {
        if (set.has(p)) return false;
        p = p.parentElement;
      }
      return true;
    });
  }

  const ClaudeAdapter = {
    name: "claude",

    detect() {
      return window.location.hostname.toLowerCase().includes("claude.ai");
    },

    getPromptInput() {
      const el = findPromptInput(INPUT_SELECTOR);
      if (!el) return null;
      const raw = el.innerText !== undefined && el.innerText !== "" ? el.innerText : (el.value || "");
      return raw.trim() ? raw : "";
    },

    async insertPrompt(text) {
      const el = findPromptInput(INPUT_SELECTOR);
      if (!el) return;
      el.focus();

      if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
        const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
        if (descriptor && descriptor.set) {
          descriptor.set.call(el, text);
        } else {
          el.value = text;
        }
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        let execOk = false;
        try {
          document.execCommand("selectAll", false, null);
          execOk = document.execCommand("insertText", false, text);
        } catch {
          execOk = false;
        }
        if (!execOk) {
          el.innerText = text;
          el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
    },

    getActiveModel() {
      const selectors = [
        "[data-testid='model-selector-dropdown']",
        "[class*='ModelSelector']",
      ];

      for (const sel of selectors) {
        const el = document.querySelector(sel);
        const txt = (el?.textContent || "").toLowerCase();
        if (txt.includes("opus")) {
          if (txt.includes("4.6")) return { name: "Claude Opus 4.6", limit: 200000, family: "claude" };
          if (txt.includes("4.5")) return { name: "Claude Opus 4.5", limit: 200000, family: "claude" };
          if (txt.includes("4.1")) return { name: "Claude Opus 4.1", limit: 200000, family: "claude" };
          if (/\b4\b/.test(txt)) return { name: "Claude Opus 4", limit: 200000, family: "claude" };
          return { name: "Claude 3 Opus", limit: 200000, family: "claude" };
        }
        if (txt.includes("sonnet")) {
          if (txt.includes("4.6")) return { name: "Claude Sonnet 4.6", limit: 200000, family: "claude" };
          if (txt.includes("4.5")) return { name: "Claude Sonnet 4.5", limit: 200000, family: "claude" };
          if (/\b4\b/.test(txt)) return { name: "Claude Sonnet 4", limit: 200000, family: "claude" };
          if (txt.includes("3.7")) return { name: "Claude 3.7 Sonnet", limit: 200000, family: "claude" };
          if (txt.includes("3.5")) return { name: "Claude 3.5 Sonnet", limit: 200000, family: "claude" };
          return { name: "Claude Sonnet 4.5", limit: 200000, family: "claude" };
        }
        if (txt.includes("haiku")) {
          if (txt.includes("4.5")) return { name: "Claude Haiku 4.5", limit: 200000, family: "claude" };
          return { name: "Claude 3.5 Haiku", limit: 200000, family: "claude" };
        }
      }

      return { name: "Claude 3.5 Sonnet", limit: 200000, family: "claude" };
    },

    getConversationTurns() {
      const turns = [];
      const messageContainers = document.querySelectorAll(
        "[data-testid='user-message'], [data-testid='chat-message'], .font-claude-message, [data-is-streaming], div[class*='MessageContainer'], div[class*='ChatTurn']"
      );

      if (messageContainers.length > 0) {
        dedupeTopLevel(messageContainers).forEach((el) => {
          const isUser = Boolean(
            el.getAttribute?.("data-testid") === "user-message" ||
            el.closest("[data-testid='user-message']") ||
            el.querySelector("[data-testid='user-message']") ||
            (el.className || "").includes("UserMessage")
          );

          const content = el.querySelector(".standard-markdown, .font-claude-response, .font-user-message, div[class*='font-user-message']") || el;
          const text = (content.innerText || content.textContent || "").trim();
          if (text) {
            turns.push({
              role: isUser ? "user" : "assistant",
              text,
            });
          }
        });
      } else {
        const genericTurns = document.querySelectorAll("main div.grid.grid-cols-1 > div");
        genericTurns.forEach((turnEl) => {
          const text = (turnEl.innerText || "").trim();
          if (text && text.length > 5) {
            const isUser = turnEl.querySelector("[class*='user']") != null;
            turns.push({
              role: isUser ? "user" : "assistant",
              text,
            });
          }
        });
      }

      return turns;
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = ClaudeAdapter;
  } else {
    global.PromptPlusClaudeAdapter = ClaudeAdapter;
  }
})(typeof window !== "undefined" ? window : globalThis);
