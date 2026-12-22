/**
 * Prompt+ Web Platform <-> Extension Sync Bridge
 * Enables zero-friction, bi-directional synchronization between the Prompt+ Web Platform and Extension.
 */
(function () {
  "use strict";

  // Read the shipping version so it cannot drift from manifest.json.
  const EXTENSION_VERSION = chrome.runtime.getManifest().version;

  // 1. Declare extension availability in the web page window context
  try {
    const script = document.createElement("script");
    script.textContent = `
      window.__PROMPT_PLUS_EXTENSION__ = {
        installed: true,
        version: "${EXTENSION_VERSION}",
        active: true,
        lastSeen: new Date().toISOString()
      };
      window.dispatchEvent(new CustomEvent("promptplus:extension_ready", {
        detail: { version: "${EXTENSION_VERSION}", timestamp: Date.now() }
      }));
    `;
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  } catch (err) {
    console.debug("[Prompt+ Bridge] Context injection note:", err);
  }

  // 2. Pull the session from the app's own origin. This runs as a content script,
  // so page JavaScript cannot forge the token or identity the way a
  // window.postMessage bridge allowed. The cookie stays same-origin, which is why
  // this works where the worker's cross-origin fetch cannot send it.
  async function syncSession() {
    try {
      const res = await fetch("/api/v1/auth/extension-sync", {
        credentials: "include",
        headers: {
          "X-PromptPlus-Client": "chrome-extension",
          "X-Requested-With": "XMLHttpRequest",
        },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.authenticated) {
        chrome.runtime.sendMessage({ action: "saveSessionFromWeb", authenticated: false }, () => {
          void chrome.runtime.lastError;
        });
      }
      if (!data?.authenticated) return;
      chrome.runtime.sendMessage({
        action: "saveSessionFromWeb",
        ...data,
        ...(data.connectedProviders !== undefined ? { connectedProviders: data.connectedProviders } : {}),
      }, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // Ignore context invalidation and offline states.
    }
  }

  // 3. Listen for manual custom sync events dispatched by React components
  window.addEventListener("promptplus:request_sync", () => {
    void syncSession();
  });

  // 4. Initial sync on DOM content loaded
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => void syncSession());
  } else {
    void syncSession();
  }
})();
