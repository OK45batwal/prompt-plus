/**
 * Prompt+ ChatGPT Adapter with Real-Time Conversation & Sub-Model Token Scraper
 */
(function (global) {
  "use strict";

  const INPUT_SELECTOR =
    "#prompt-textarea, textarea[data-id='root'], div[contenteditable='true']#prompt-textarea, textarea#prompt-textarea";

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

  function matchChatGPTModel(txt) {
    if (!txt) return null;
    const lower = txt.toLowerCase();
    if (/\bgpt-?5\b/.test(lower)) return { name: "GPT-5", limit: 256000, family: "chatgpt" };
    if (/\bgpt-?4\.5\b/.test(lower)) return { name: "GPT-4.5", limit: 128000, family: "chatgpt" };
    if (/\bgpt-?4\.1\b/.test(lower)) return { name: "GPT-4.1", limit: 1000000, family: "chatgpt" };
    if (/\bo4-mini\b/.test(lower)) return { name: "o4-mini", limit: 200000, family: "chatgpt" };
    if (/\bo3-mini\b/.test(lower)) return { name: "o3-mini", limit: 200000, family: "chatgpt" };
    if (/\bo3\b/.test(lower)) return { name: "o3", limit: 200000, family: "chatgpt" };
    if (/\bo1-mini\b/.test(lower)) return { name: "o1-mini", limit: 128000, family: "chatgpt" };
    if (/\bo1\b/.test(lower)) return { name: "o1", limit: 200000, family: "chatgpt" };
    if (/4o[\s-]?mini/.test(lower)) return { name: "GPT-4o mini", limit: 128000, family: "chatgpt" };
    if (/\bgpt-?4o\b|\b4o\b/.test(lower)) return { name: "GPT-4o", limit: 128000, family: "chatgpt" };
    if (/\bgpt-?4\b/.test(lower)) return { name: "GPT-4", limit: 32768, family: "chatgpt" };
    return null;
  }

  const ChatGPTAdapter = {
    name: "chatgpt",

    detect() {
      const host = window.location.hostname.toLowerCase();
      return host.includes("chatgpt.com") || host.includes("chat.openai.com");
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
        const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
        if (descriptor && descriptor.set) {
          descriptor.set.call(el, text);
        } else {
          el.value = text;
        }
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
      const candidates = [
        "[data-testid='model-switcher-dropdown-button']",
        "[data-testid='model-switcher']",
        "[data-testid='chat-model-selector']",
        "[aria-label*='Model' i]",
        ".model-selector",
      ];

      for (const sel of candidates) {
        const els = document.querySelectorAll(sel);
        for (const el of els) {
          const matched = matchChatGPTModel((el.textContent || "").trim());
          if (matched) return matched;
        }
      }

      const urlParams = new URLSearchParams(window.location.search);
      const modelParam = urlParams.get("model");
      const matchedParam = matchChatGPTModel(modelParam);
      if (matchedParam) return matchedParam;

      return { name: "GPT-4o", limit: 128000, family: "chatgpt" };
    },

    getConversationTurns() {
      const turns = [];
      let messageElements = document.querySelectorAll("[data-message-author-role]");
      if (!messageElements || messageElements.length === 0) {
        messageElements = document.querySelectorAll("article, [data-message-id], div[class*='agent-turn']");
      }

      dedupeTopLevel(messageElements).forEach((el) => {
        const roleAttr = el.getAttribute("data-message-author-role");
        let role = "user";

        if (roleAttr) {
          role = roleAttr === "assistant" ? "assistant" : "user";
        } else if (
          el.querySelector(".markdown") ||
          el.querySelector("[data-message-author-role='assistant']") ||
          (el.className || "").includes("agent-turn")
        ) {
          role = "assistant";
        }

        const blocks = typeof el.querySelectorAll === "function"
          ? el.querySelectorAll(".markdown, .whitespace-pre-wrap, div[class*='text-message']")
          : null;
        let text = "";
        if (blocks && blocks.length > 0) {
          text = Array.from(blocks)
            .map((b) => (b.innerText || b.textContent || "").trim())
            .filter(Boolean)
            .join("\n");
        } else {
          const contentNode = el.querySelector(".whitespace-pre-wrap, .markdown, div[class*='text-message']") || el;
          text = contentNode ? (contentNode.innerText || contentNode.textContent || "").trim() : "";
        }
        if (text) {
          turns.push({ role, text });
        }
      });

      return turns;
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = ChatGPTAdapter;
  } else {
    global.PromptPlusChatGPTAdapter = ChatGPTAdapter;
  }
})(typeof window !== "undefined" ? window : globalThis);
