/**
 * Prompt+ Perplexity Adapter with Real-Time Conversation & Model Scraper
 */
(function (global) {
  "use strict";

  const INPUT_SELECTOR =
    "textarea[placeholder*='Ask anything'], textarea[placeholder*='Ask follow-up'], div[contenteditable='true']#ask-input, div[contenteditable='true'][role='textbox'], textarea";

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

  const PerplexityAdapter = {
    name: "perplexity",

    detect() {
      return window.location.hostname.toLowerCase().includes("perplexity.ai");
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
        "[class*='model-picker']",
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        const txt = (el?.textContent || "").trim();
        if (txt) {
          const lower = txt.toLowerCase();
          if (lower.includes("claude")) return { name: txt, limit: 200000, family: "perplexity" };
          if (lower.includes("gpt-4o") || lower.includes("gpt-4.1") || lower.includes("gpt-5")) return { name: txt, limit: 128000, family: "perplexity" };
          if (lower.includes("sonar") || lower.includes("r1") || lower.includes("grok")) return { name: txt, limit: 128000, family: "perplexity" };
        }
      }
      return {
        name: "Perplexity Pro",
        limit: 32768,
        family: "perplexity",
      };
    },

    getConversationTurns() {
      const turns = [];
      let messages = document.querySelectorAll("main h1, main [data-testid='answer'], main .prose");
      if (!messages || messages.length === 0) {
        messages = document.querySelectorAll("div.border-borderMain, div[class*='answer-wrapper']");
      }

      dedupeTopLevel(messages).forEach((node) => {
        const text = (node.innerText || "").trim();
        if (text && text.length > 5) {
          const isUser = Boolean(
            (node.tagName || "").toUpperCase() === "H1" ||
            node.querySelector("[class*='query']") ||
            (node.className || "").includes("query")
          );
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
    module.exports = PerplexityAdapter;
  } else {
    global.PromptPlusPerplexityAdapter = PerplexityAdapter;
  }
})(typeof window !== "undefined" ? window : globalThis);
