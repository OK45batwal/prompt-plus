/**
 * Prompt+ Grok Adapter with Real-Time Conversation & Model Scraper
 */
(function (global) {
  "use strict";

  const INPUT_SELECTOR =
    "textarea[placeholder*='Ask Grok'], textarea[placeholder*='Grok'], textarea[aria-label*='Grok' i], div.tiptap.ProseMirror[contenteditable='true'], div[contenteditable='true'][data-placeholder*='Grok'], div[contenteditable='true'][role='textbox'], textarea";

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

  const GrokAdapter = {
    name: "grok",

    detect() {
      const host = window.location.hostname.toLowerCase();
      return host.includes("grok.com") || host.includes("x.ai") || (host.includes("x.com") && window.location.pathname.includes("grok"));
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
      const selectors = [
        "button[aria-label*='model' i]",
        "[data-testid*='model-selector']",
        "[class*='model-selector']",
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        const txt = (el?.textContent || "").toLowerCase();
        if (txt.includes("grok 4") || /\b4\b/.test(txt)) return { name: "Grok 4", limit: 256000, family: "grok" };
        if (txt.includes("mini")) return { name: "Grok 3 Mini", limit: 131072, family: "grok" };
        if (txt.includes("grok 3") || /\b3\b/.test(txt)) return { name: "Grok 3", limit: 128000, family: "grok" };
        if (txt.includes("grok 2") || /\b2\b/.test(txt)) return { name: "Grok 2", limit: 128000, family: "grok" };
      }
      return {
        name: "Grok 3",
        limit: 128000,
        family: "grok",
      };
    },

    getConversationTurns() {
      const turns = [];
      const messages = document.querySelectorAll("div[data-testid*='message'], div[class*='message-row'], div[class*='response']");

      dedupeTopLevel(messages).forEach((node) => {
        const text = (node.innerText || "").trim();
        if (text && text.length > 3) {
          const isUser = Boolean(node.querySelector("[class*='user']") || (node.className || "").includes("user"));
          turns.push({
            role: isUser ? "user" : "assistant",
            text,
          });
        }
      });

      return turns;
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = GrokAdapter;
  } else {
    global.PromptPlusGrokAdapter = GrokAdapter;
  }
})(typeof window !== "undefined" ? window : globalThis);
