/**
 * Prompt+ DeepSeek Adapter with Real-Time Conversation & Sub-Model Token Scraper
 */
(function (global) {
  "use strict";

  const INPUT_SELECTOR =
    "textarea#chat-input, textarea[placeholder*='DeepSeek'], div[contenteditable='true']#chat-input, textarea";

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

  const DeepSeekAdapter = {
    name: "deepseek",

    detect() {
      const host = window.location.hostname.toLowerCase();
      return host.includes("chat.deepseek.com") || host.includes("deepseek.com");
    },

    getPromptInput() {
      const el = findPromptInput(INPUT_SELECTOR);
      if (!el) return null;
      const raw = el.value !== undefined && el.value !== "" ? el.value : (el.innerText || "");
      return raw.trim() ? raw : "";
    },

    async insertPrompt(text) {
      const el = findPromptInput(INPUT_SELECTOR);
      if (!el) return;
      el.focus();

      if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
        const proto = el.tagName === "TEXTAREA" ? (window.HTMLTextAreaElement?.prototype || HTMLTextAreaElement.prototype) : (window.HTMLInputElement?.prototype || HTMLInputElement.prototype);
        const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
        if (descriptor && descriptor.set) {
          descriptor.set.call(el, text);
        } else {
          el.value = text;
        }
        el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (el.isContentEditable || el.getAttribute("contenteditable") === "true") {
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
      // Check if DeepSeek R1 (reasoner) or V3 is active
      const reasonerBtn = document.querySelector("button[class*='think'], div[class*='reasoner']");
      const isR1 = reasonerBtn && (reasonerBtn.getAttribute("aria-checked") === "true" || reasonerBtn.className.includes("active"));
      return {
        name: isR1 ? "DeepSeek R1" : "DeepSeek V3",
        limit: 128000,
        family: "deepseek",
      };
    },

    getConversationTurns() {
      const turns = [];
      const messages = document.querySelectorAll(
        ".chat-message-list > div, div[class*='chat-message'], div[class*='bubble']"
      );

      dedupeTopLevel(messages).forEach((node) => {
        if (node.closest?.("footer, [class*='disclaimer'], [class*='footer']")) return;
        const text = (node.innerText || "").trim();
        if (!text || text.length <= 3 || /^ai-generated,\s*for reference only/i.test(text)) return;
        const cls = (node.className || "").toLowerCase();
        const isUser = Boolean(
          node.querySelector("[class*='user'], [data-role='user']") ||
          cls.includes("user") ||
          node.getAttribute?.("data-role") === "user"
        );
        turns.push({
          role: isUser ? "user" : "assistant",
          text,
        });
      });

      return turns;
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = DeepSeekAdapter;
  } else {
    global.PromptPlusDeepSeekAdapter = DeepSeekAdapter;
  }
})(typeof window !== "undefined" ? window : globalThis);
