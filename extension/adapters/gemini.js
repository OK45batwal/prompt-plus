/**
 * Prompt+ Gemini Adapter with Real-Time Conversation & Sub-Model Token Scraper
 */
(function (global) {
  "use strict";

  const INPUT_SELECTOR =
    "rich-textarea .ql-editor, rich-textarea div[contenteditable='true'], rich-textarea textarea, input-area-v2 div[contenteditable='true'], div.input-area div[contenteditable='true'], div[aria-label*='Enter a prompt'], div[aria-label*='Ask Gemini'], textarea";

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

  const GeminiAdapter = {
    name: "gemini",

    detect() {
      const host = window.location.hostname.toLowerCase();
      return host.includes("gemini.google.com") || host.includes("aistudio.google.com");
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
        ".model-picker-btn",
        "button[aria-label*='model' i]",
        "[data-test-id='bard-mode-menu-button']",
        "[data-test-id*='model-dropdown']",
        "ms-model-selector",
        "ms-picker",
      ];

      for (const sel of selectors) {
        const el = document.querySelector(sel);
        const txt = (el?.textContent || "").toLowerCase();
        if (txt.includes("2.5 pro")) return { name: "Gemini 2.5 Pro", limit: 1000000, family: "gemini" };
        if (txt.includes("2.5 flash")) return { name: "Gemini 2.5 Flash", limit: 1000000, family: "gemini" };
        if (txt.includes("1.5 pro")) return { name: "Gemini 1.5 Pro", limit: 2000000, family: "gemini" };
        if (txt.includes("pro")) return { name: "Gemini 2.5 Pro", limit: 1000000, family: "gemini" };
        if (txt.includes("flash") || txt.includes("2.0")) return { name: "Gemini 2.0 Flash", limit: 1000000, family: "gemini" };
      }

      return { name: "Gemini 2.0 Flash", limit: 1000000, family: "gemini" };
    },

    getConversationTurns() {
      const turns = [];
      const host = (window.location.hostname || "").toLowerCase();
      if (host.includes("aistudio.google.com")) {
        const studioTurns = document.querySelectorAll("ms-chat-turn");
        if (studioTurns.length > 0) {
          dedupeTopLevel(studioTurns).forEach((node) => {
            const roleAttr = (node.getAttribute?.("data-turn-role") || "").toLowerCase();
            const isUser = roleAttr === "user" || Boolean(node.querySelector?.("[data-turn-role='user']"));
            const text = (node.innerText || node.textContent || "").trim();
            if (text) {
              turns.push({ role: isUser ? "user" : "assistant", text });
            }
          });
          return turns;
        }
      }

      let structured = document.querySelectorAll("user-query, model-response");
      if (!structured || structured.length === 0) {
        structured = document.querySelectorAll(
          ".user-query-container, .model-response-container, [data-test-id='user-query'], [data-test-id='model-response']"
        );
      }

      if (structured && structured.length > 0) {
        dedupeTopLevel(structured).forEach((node) => {
          const tag = (node.tagName || "").toLowerCase();
          const cls = (node.className || "").toLowerCase();
          const testId = (node.getAttribute?.("data-test-id") || "").toLowerCase();
          const isUser = tag.includes("user") || cls.includes("user") || testId.includes("user");
          const text = (node.innerText || node.textContent || "").trim();
          if (text) {
            turns.push({
              role: isUser ? "user" : "assistant",
              text,
            });
          }
        });
      } else {
        const messages = document.querySelectorAll(".conversation-container message-content, div[class*='chat-turn']");
        dedupeTopLevel(messages).forEach((node) => {
          const text = (node.innerText || "").trim();
          if (text) {
            const isUser = Boolean(node.closest("[class*='user']") || (node.className || "").includes("user"));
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
    module.exports = GeminiAdapter;
  } else {
    global.PromptPlusGeminiAdapter = GeminiAdapter;
  }
})(typeof window !== "undefined" ? window : globalThis);
