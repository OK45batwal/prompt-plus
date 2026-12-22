/**
 * Automated Test Plan Runner for Prompt+ Architect AI Extension
 * Tests Tokenizer, Adapters, Context Runway Analyzer & State Handlers
 */
const fs = require("fs");
const path = require("path");

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

console.log("\n==================================================");
console.log("   PROMPT+ ARCHITECT AI - EXTENSION TEST PLAN     ");
console.log("==================================================\n");

// -------------------------------------------------------------------
// TEST SUITE 1: Tokenizer & Conversation Analyzer
// -------------------------------------------------------------------
console.log("TEST SUITE 1: Tokenizer & Conversation Analyzer");
const tokenizerPath = path.join(__dirname, "lib", "tokenizer.js");
const tokenizerCode = fs.readFileSync(tokenizerPath, "utf8");

// Mock environment for tokenizer
const mockGlobal = {};
const tokenizerModule = {};
const runTokenizer = new Function("global", "module", "exports", tokenizerCode);
runTokenizer(mockGlobal, tokenizerModule, tokenizerModule.exports = {});
const Tokenizer = tokenizerModule.exports || mockGlobal.PromptPlusTokenizer;

assert(typeof Tokenizer.countTokens === "function", "countTokens function exists");
assert(typeof Tokenizer.analyzeConversation === "function", "analyzeConversation function exists");

// Test token counting
const sampleText = "Build a robust enterprise Next.js authentication system with JWT and rate limiting.";
const tokenCount = Tokenizer.countTokens(sampleText);
assert(tokenCount > 10 && tokenCount <= 30, `Accurate token count estimation (Got: ${tokenCount})`);

// Test empty conversation analysis
const emptyAnalysis = Tokenizer.analyzeConversation([], 128000, "chatgpt");
assert(emptyAnalysis.totalTokens === 0, "Empty conversation totalTokens is 0");
assert(emptyAnalysis.tokensRemaining === 128000, "Empty conversation tokensRemaining equals limit");
assert(emptyAnalysis.percentUsed === 0, "Empty conversation percentUsed is 0");
assert(emptyAnalysis.burnRate === "steady", "Empty conversation burnRate is steady");
assert(emptyAnalysis.turnCount === 0, "Empty conversation turnCount is 0");

// Test multi-turn conversation analysis
const mockTurns = [
  { role: "user", text: "How do I implement rate limiting in Next.js 15?" },
  { role: "assistant", text: "To implement rate limiting in Next.js 15, you can use Upstash Redis with the sliding window algorithm. Here is a production-ready example with edge middleware and defensive fallbacks..." },
  { role: "user", text: "Add unit tests using Vitest." },
  { role: "assistant", text: "Here are comprehensive Vitest unit tests covering IP extraction, Redis timeout handling, and 429 status code responses..." }
];
const turnAnalysis = Tokenizer.analyzeConversation(mockTurns, 128000, "chatgpt");
assert(turnAnalysis.turnCount === 4, "Detected 4 conversation turns");
assert(turnAnalysis.userTokens > 0, `Computed user role tokens (${turnAnalysis.userTokens})`);
assert(turnAnalysis.aiTokens > turnAnalysis.userTokens, `AI output tokens greater than user input (${turnAnalysis.aiTokens} vs ${turnAnalysis.userTokens})`);
assert(turnAnalysis.totalTokens === turnAnalysis.userTokens + turnAnalysis.aiTokens, "Total tokens matches sum of user and AI tokens");
assert(turnAnalysis.tokensRemaining === 128000 - turnAnalysis.totalTokens, "Tokens remaining calculated correctly");
assert(turnAnalysis.estimatedMessagesLeft > 0, `Estimated exchanges left calculated (${turnAnalysis.estimatedMessagesLeft})`);

// Test heavy burn rate classification
const largeTurns = [];
for (let i = 0; i < 20; i++) {
  largeTurns.push({ role: "user", text: "Analyze this 2000-line code snippet:\n" + "const x = 1;\n".repeat(400) });
  largeTurns.push({ role: "assistant", text: "Here is the comprehensive refactoring:\n" + "function optimize() { return true; }\n".repeat(600) });
}
const heavyAnalysis = Tokenizer.analyzeConversation(largeTurns, 128000, "chatgpt");
assert(heavyAnalysis.burnRate === "heavy", `Correctly identified heavy burn rate (Got: ${heavyAnalysis.burnRate})`);
assert(heavyAnalysis.percentUsed > 0, `Percent used computed for heavy turns (${heavyAnalysis.percentUsed}%)`);

// -------------------------------------------------------------------
// TEST SUITE 2: Platform Adapters (ChatGPT, Claude, Gemini, etc.)
// -------------------------------------------------------------------
console.log("\nTEST SUITE 2: Platform Adapters Contract & Resilience");

const adapterFiles = [
  { file: "chatgpt.js", key: "PromptPlusChatGPTAdapter", name: "chatgpt" },
  { file: "claude.js", key: "PromptPlusClaudeAdapter", name: "claude" },
  { file: "gemini.js", key: "PromptPlusGeminiAdapter", name: "gemini" },
  { file: "deepseek.js", key: "PromptPlusDeepSeekAdapter", name: "deepseek" },
  { file: "grok.js", key: "PromptPlusGrokAdapter", name: "grok" },
  { file: "perplexity.js", key: "PromptPlusPerplexityAdapter", name: "perplexity" },
];

// Mock browser DOM environment
global.window = { location: { hostname: "chatgpt.com" } };
global.document = {
  querySelector: () => null,
  querySelectorAll: () => []
};

for (const item of adapterFiles) {
  const filePath = path.join(__dirname, "adapters", item.file);
  const code = fs.readFileSync(filePath, "utf8");
  const mod = {};
  const runAdapter = new Function("global", "module", "exports", code);
  runAdapter(global.window, mod, mod.exports = {});
  const adapter = mod.exports || global.window[item.key];

  assert(adapter != null, `Adapter ${item.file} instantiated`);
  assert(adapter.name === item.name, `Adapter ${item.file} name matches "${item.name}"`);
  assert(typeof adapter.detect === "function", `Adapter ${item.file} implements detect()`);
  assert(typeof adapter.getPromptInput === "function", `Adapter ${item.file} implements getPromptInput()`);
  assert(typeof adapter.insertPrompt === "function", `Adapter ${item.file} implements insertPrompt()`);
  assert(typeof adapter.getActiveModel === "function", `Adapter ${item.file} implements getActiveModel()`);
  assert(typeof adapter.getConversationTurns === "function", `Adapter ${item.file} implements getConversationTurns()`);

  // Verify graceful handling with null/empty DOM
  const fallbackModel = adapter.getActiveModel();
  assert(fallbackModel != null && fallbackModel.limit > 0, `Adapter ${item.file} returns valid fallback model: ${fallbackModel.name} (${fallbackModel.limit} tok)`);
  const turns = adapter.getConversationTurns();
  assert(Array.isArray(turns), `Adapter ${item.file} returns array for turns on empty DOM`);
}

// -------------------------------------------------------------------
// TEST SUITE 3: Manifest & Content Script Integration
// -------------------------------------------------------------------
console.log("\nTEST SUITE 3: Manifest & In-Page Widget Integration");

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "manifest.json"), "utf8"));
assert(/^\d+\.\d+\.\d+$/.test(manifest.version), "Manifest has a valid release version");
// A README header that drifts from the manifest is how the store upload got
// blocked on "is this newer than 3.x?".
assert(
  fs.readFileSync(path.join(__dirname, "README.md"), "utf8").includes(`v${manifest.version}`),
  `README.md header states the manifest version (v${manifest.version})`
);
assert(!manifest.permissions.includes("notifications"), "Unverified capacity does not request notifications permission");
assert(manifest.permissions.includes("storage"), "Manifest has storage permission");
// The side panel is the longer workspace: the manifest declares the page and the permission.
assert(manifest.side_panel && manifest.side_panel.default_path === "sidepanel.html", "Manifest points the side panel at sidepanel.html");
assert(manifest.permissions.includes("sidePanel"), "Manifest has the sidePanel permission");

const contentScriptEntry = manifest.content_scripts[0];
assert(contentScriptEntry.js.includes("content.js"), "content.js is present in content_scripts");
assert(contentScriptEntry.js.includes("lib/tokenizer.js"), "tokenizer.js is loaded before content.js");
// One diff renderer, shared by the in-page review panel and the popup review step.
assert(contentScriptEntry.js.includes("lib/diff.js"), "diff.js is loaded in the content script");
assert(contentScriptEntry.js.indexOf("lib/diff.js") < contentScriptEntry.js.indexOf("content.js"), "diff.js loads before content.js");

// Check content.js for unified dock markup & absence of duplicate overlay calls
const contentCode = fs.readFileSync(path.join(__dirname, "content.js"), "utf8");
assert(contentCode.includes("pp-unified-dock"), "content.js creates .pp-unified-dock");
assert(contentCode.includes("pp-dock-enhance"), "content.js has #pp-dock-enhance");
assert(contentCode.includes("pp-dock-runway"), "content.js has #pp-dock-runway");
assert(contentCode.includes("pp-runway-dot"), "content.js has #pp-runway-dot");
assert(contentCode.includes("pp-dock-tones"), "content.js has #pp-dock-tones quick tone buttons");
assert(contentCode.includes("pp-dock-studio-btn"), "content.js has #pp-dock-studio-btn");
// The dock is pinned to the composer: no drag, no remembered position.
assert(contentCode.includes("pp-dock-context-btn"), "content.js has the #pp-dock-context-btn chat-context button");
assert(contentCode.includes("pp_chat_context_v1"), "content.js keeps one saved chat context under a single storage key");
assert(contentCode.includes("getConversationTurns") && contentCode.includes("buildContextText"), "the saved context is built from the adapter's visible turns");
assert(contentCode.includes("chrome.storage.local"), "the saved chat context is persisted in extension storage");
assert(!contentCode.includes("setupDraggable"), "content.js no longer makes the dock draggable");
assert(!contentCode.includes("pp_dock_custom_pos"), "content.js no longer remembers a dragged dock position");
assert(contentCode.includes("function resolveComposerBox"), "content.js anchors the dock to the whole composer box, not the input's wrapper");
assert(contentCode.includes("rect.bottom + 8"), "content.js places the dock under the composer's bottom edge");
assert(!contentCode.includes("window.PromptPlusRunwayOverlay.init()"), "content.js does NOT call obsolete PromptPlusRunwayOverlay.init()");
assert(!contentCode.includes("window.PromptPlusRunwayOverlay.update("), "content.js does NOT call obsolete PromptPlusRunwayOverlay.update()");

// The enhancement preview must not steal Tab, must offer Undo, and is deliberately non-modal.
assert(!contentCode.includes('event.key === "Tab"'), "content.js does not hijack Tab in the enhancement preview");
assert(contentCode.includes("pp-preview-undo"), "content.js offers an Undo action for applied enhancements");
assert(!contentCode.includes('"aria-modal"'), "content.js keeps the enhancement preview non-modal (no aria-modal)");

// -------------------------------------------------------------------
// TEST SUITE 4: Popup Dimensions & Layout Ergonomics
// -------------------------------------------------------------------
console.log("\nTEST SUITE 4: Popup Dimensions & Layout Ergonomics");

const popupHtml = fs.readFileSync(path.join(__dirname, "popup.html"), "utf8");
assert(popupHtml.includes("width: 410px;"), "Popup body width standardized to 410px");
assert(popupHtml.includes("height: 560px;"), "Popup body height standardized to 560px (within Chrome 600px ceiling)");
assert(popupHtml.includes("max-height: 560px;"), "Popup body max-height set to 560px");
assert(popupHtml.includes("height: 86px;"), "Input textarea height optimized to 86px for instant fit");
assert(popupHtml.includes("context-runway-card"), "Popup has context-runway-card");
assert(popupHtml.includes("runway-ring-fg"), "Popup has circular progress ring");

const popupJs = fs.readFileSync(path.join(__dirname, "popup.js"), "utf8");
assert(popupHtml.includes('id="mode-device"') && popupHtml.includes('id="mode-api"'), "popup.html renders #mode-device and #mode-api");
assert(!popupHtml.includes('id="mode-algo"'), "popup.html does not render legacy #mode-algo");
assert(popupHtml.includes("On-device") && !popupHtml.includes("Instant"), "popup.html labels On-device mode without Instant");
assert(popupJs.includes("applyLiveTokenState"), "popup.js implements applyLiveTokenState");
assert(popupJs.includes("getTokenState"), "popup.js fetches token state on open");
assert(popupJs.includes("tokenUpdate"), "popup.js listens for live tab token updates");
// The side panel keeps the popup and the Studio as alternatives, and reuses the
// same local synthesizer, enhance endpoint and brand stylesheet.
assert(popupJs.includes("chrome.sidePanel"), "popup.js feature-detects the side panel API before showing the control");
// The same chat handoff the dock offers, driven from the popup's Context panel.
assert(popupHtml.includes("chat-context-save-btn") && popupHtml.includes("chat-context-insert-btn"), "popup offers the chat-context save and insert controls");
assert(popupJs.includes("pp_chat_context_v1"), "popup reads the same saved chat context the dock writes");
assert(popupJs.includes('action: "insertSavedContext"'), "popup asks the active tab to insert the saved context");
const sidepanelHtml = fs.readFileSync(path.join(__dirname, "sidepanel.html"), "utf8");
const sidepanelJs = fs.readFileSync(path.join(__dirname, "sidepanel.js"), "utf8");
assert(sidepanelHtml.includes('id="mode-device"') && sidepanelHtml.includes('id="mode-api"'), "sidepanel.html renders #mode-device and #mode-api");
assert(!sidepanelHtml.includes('id="mode-algo"'), "sidepanel.html does not render legacy #mode-algo");
assert(sidepanelHtml.includes("On-device") && !sidepanelHtml.includes("Instant"), "sidepanel.html labels On-device mode without Instant");
assert(sidepanelHtml.includes('href="design-tokens.css"'), "Panel links the shared design tokens");
assert(sidepanelHtml.includes('class="dark"'), "Panel uses the dark brand surfaces like the popup");
assert(sidepanelHtml.includes("Enhance prompt"), "Panel uses the fixed action label");
assert(sidepanelJs.includes("PromptPlusSynthesis.synthesizeLocalPrompt"), "Panel reuses the local prompt synthesizer");
assert(sidepanelJs.includes('action: "enhancePrompt"'), "Panel reuses the popup enhance endpoint");
assert(sidepanelJs.includes("openInWebStudio"), "Panel keeps a route into the web Studio");

// -------------------------------------------------------------------
// TEST SUITE 5: Message Routing & Robust Text Injection
// -------------------------------------------------------------------
console.log("\nTEST SUITE 5: Message Routing & Robust Text Injection");

assert(contentCode.includes("chrome.runtime.onMessage.addListener"), "content.js registers chrome.runtime.onMessage listener");
assert(contentCode.includes("request.action === \"injectEnhanced\""), "content.js handles injectEnhanced action");
assert(contentCode.includes("request.action === \"enhanceSelection\""), "content.js handles enhanceSelection action");
assert(contentCode.includes("request.action === \"openEnhancePanel\""), "content.js handles openEnhancePanel action");
assert(contentCode.includes("request.action === \"getChatContext\""), "content.js handles the popup's getChatContext action");
assert(contentCode.includes("request.action === \"saveChatContext\""), "content.js handles the popup's saveChatContext action");
assert(contentCode.includes("request.action === \"insertSavedContext\""), "content.js handles the popup's insertSavedContext action");
assert(contentCode.includes("Object.getOwnPropertyDescriptor(proto, \"value\")") || contentCode.includes("getOwnPropertyDescriptor"), "content.js uses native descriptor setter for React 18/19 input/textarea");

const chatgptCode = fs.readFileSync(path.join(__dirname, "adapters", "chatgpt.js"), "utf8");
assert(chatgptCode.includes("getOwnPropertyDescriptor"), "chatgpt.js uses native prototype descriptor setter for React state sync");

const deepseekCode = fs.readFileSync(path.join(__dirname, "adapters", "deepseek.js"), "utf8");
assert(deepseekCode.includes("getOwnPropertyDescriptor"), "deepseek.js uses native prototype descriptor setter for React state sync");

const grokCode = fs.readFileSync(path.join(__dirname, "adapters", "grok.js"), "utf8");
assert(grokCode.includes("getOwnPropertyDescriptor"), "grok.js uses native prototype descriptor setter for React state sync");

const perplexityCode = fs.readFileSync(path.join(__dirname, "adapters", "perplexity.js"), "utf8");
assert(perplexityCode.includes("getOwnPropertyDescriptor"), "perplexity.js uses native prototype descriptor setter for React state sync");

assert(contentCode.includes("isCmdEnter"), "content.js implements in-chat Cmd+Enter / Ctrl+Enter compilation shortcut");
assert(popupJs.includes("if (panelResult) panelResult.style.display = \"none\";"), "popup.js cleans up panelResult on tab switching");
assert(popupJs.includes(".tone-pill-btn"), "popup.js queries .tone-pill-btn selector for tone switching");
assert(popupJs.includes("advanced-tools-toggle"), "popup.js hooks up expandable advanced tools toggle");
assert(popupJs.includes("copyResultToClipboard") && popupJs.includes("navigator.clipboard.writeText(enhancedResult)"), "popup.js implements clipboard fallback on tab injection edge cases");

// The connection label has exactly one owner: the health probe. Two writers
// drifting apart is how every signed-out user came to be told "Offline".
assert((popupJs.match(/syncStatusText\.textContent\s*=/g) || []).length === 1, "popup.js writes the connection label in exactly one place");
assert(!/if \(authData\?\.authenticated[^]*?syncStatusText/.test(popupJs), "popup.js does not let the auth-sync result override the connection label");

const backgroundJs = fs.readFileSync(path.join(__dirname, "background.js"), "utf8");
assert(backgroundJs.includes('cachedHealthState.status === "unknown" ? await pingServerHealth()'), "background.js probes before answering getHealthStatus on a cold worker");
assert(backgroundJs.includes("function isInternalExtensionSender(sender)"), "background.js implements internal extension sender origin verification");
assert(backgroundJs.includes("function isTrustedWebSender(sender)"), "background.js implements trusted web platform sender origin verification");
assert(backgroundJs.includes("if (!isInternalExtensionSender(sender))") && backgroundJs.includes("saveApiKey") && backgroundJs.includes("getApiKey"), "background.js restricts API key access to internal extension callers only");

// -------------------------------------------------------------------
// TEST SUITE 6: Provider Routing, Device Isolation, Context & Truthfulness
// -------------------------------------------------------------------
console.log("\nTEST SUITE 6: Provider Routing, Device Isolation, Context & Truthfulness");

const providerPath = path.join(__dirname, "lib", "provider.js");
assert(fs.existsSync(providerPath), "extension/lib/provider.js exists");
const providerLib = require(providerPath);
assert(providerLib.detectProvider("sk-proj-1234567890") === "openai", "detectProvider identifies OpenAI keys");
assert(providerLib.detectProvider("sk-ant-api03-123456") === "anthropic", "detectProvider identifies Anthropic keys");
assert(providerLib.detectProvider("sk-or-v1-123456") === "openrouter", "detectProvider identifies OpenRouter keys");
assert(providerLib.detectProvider("AIzaSyDummyGoogleKey") === "google", "detectProvider identifies Google Gemini keys");
assert(providerLib.detectProvider("nvapi-1234567890") === "nvidia", "detectProvider identifies NVIDIA NIM keys");
assert(providerLib.detectProvider("unknown-key-format") === null, "detectProvider returns null for unknown key prefixes");
assert(providerLib.maskKeyLast4("sk-proj-abcd1234") === "1234", "maskKeyLast4 returns last 4 characters");

assert(contentScriptEntry.js.includes("lib/provider.js"), "manifest.json loads lib/provider.js in content_scripts");
assert(contentScriptEntry.js.indexOf("lib/provider.js") < contentScriptEntry.js.indexOf("content.js"), "lib/provider.js loads before content.js");
assert(backgroundJs.includes("SUPPORTED_PROVIDERS.includes(resolvedProvider)"), "background.js validates explicit or detected provider against SUPPORTED_PROVIDERS");
assert(backgroundJs.includes("Unknown API key provider"), "background.js rejects unknown provider when an API key is set");

// No device-to-cloud fallback: device mode falls back only to local deterministic engine
const popupDeviceSection = popupJs.slice(popupJs.indexOf('currentMode === "device"'), popupJs.indexOf('currentMode === "api"'));
assert(popupDeviceSection.includes("synthesizeLocalPrompt"), "popup.js device mode falls back to local deterministic engine");
assert(!popupDeviceSection.includes('action: "enhancePrompt"'), "popup.js device mode never falls back to cloud enhancePrompt");
const sidepanelDeviceSection = sidepanelJs.slice(sidepanelJs.indexOf('currentMode === "device"'), sidepanelJs.indexOf('currentMode === "api"'));
assert(sidepanelDeviceSection.includes("synthesizeLocalPrompt"), "sidepanel.js device mode falls back to local deterministic engine");
assert(!sidepanelDeviceSection.includes('action: "enhancePrompt"'), "sidepanel.js device mode never falls back to cloud enhancePrompt");
assert(!backgroundJs.includes("synthesizeLocalPrompt"), "background.js does not silently fall back to local engine on cloud failure");

// Context rules (activeContext) forwarded in cloud enhancement
assert(backgroundJs.includes("activeContext = request.activeContext ?? request.context") && backgroundJs.includes("...(activeContext !== undefined ? { activeContext } : {})"), "background.js forwards activeContext in enhancePrompt payload");
assert(popupJs.includes("activeContext: getActiveContextList()"), "popup.js sends activeContext in cloud enhancement");
assert(sidepanelJs.includes("activeContext,") && sidepanelJs.includes('action: "enhancePrompt"'), "sidepanel.js sends activeContext in cloud enhancement");
assert(contentCode.includes("activeContext") && contentCode.includes('action: "enhancePrompt"'), "content.js sends activeContext in dock cloud enhancement");

// Cloud save and API requests use Authorization: Bearer token
assert(backgroundJs.includes('headers.Authorization = `Bearer ${extensionToken}`'), "background.js sends Authorization: Bearer token on extension requests");
assert(backgroundJs.indexOf('request.action === "saveToCloudPrompt"') !== -1 && popupJs.includes('action: "saveToCloudPrompt"') && sidepanelJs.includes('action: "saveToCloudPrompt"'), "popup.js and sidepanel.js route cloud saves via saveToCloudPrompt");

// Real Library data (recentPrompts mapped, no savedBlocks default injection)
assert(popupJs.includes("mapRecentPrompts(authData.recentPrompts)"), "popup.js maps real recentPrompts from auth sync");
assert(!popupJs.includes("DEFAULT_SAVED_BLOCKS") && !popupHtml.includes("quota-used") && !popupHtml.includes("quota-limit"), "popup has no fake 100 monthly quota meter or default savedBlocks injection");
assert(!sidepanelJs.includes("DEFAULT_SAVED_BLOCKS") && !sidepanelHtml.includes("quota-used"), "sidepanel has no fake monthly quota meter or default savedBlocks injection");

// -------------------------------------------------------------------
// TEST SUITE 7: Secret Egress & Page-Trust Boundaries
// -------------------------------------------------------------------
console.log("\nTEST SUITE 7: Secret Egress & Page-Trust Boundaries");

// Bearer tokens, provider keys, and prompt text must never travel to a plaintext host.
assert(!backgroundJs.includes('"http://localhost:3000"'), "background.js does not retry API calls against plaintext localhost");
assert(backgroundJs.includes('filter((url) => url.startsWith("https://"))'), "background.js filters every API target to HTTPS before attaching secrets");
const plaintextHosts = manifest.host_permissions.filter((host) => host.startsWith("http://"));
assert(plaintextHosts.length === 0, "manifest.json grants no plaintext http:// host permissions");
const bridgeEntry = manifest.content_scripts.find((script) => script.js.includes("web-bridge.js"));
assert(Boolean(bridgeEntry) && bridgeEntry.matches.every((match) => match.startsWith("https://")), "web-bridge.js only runs on the HTTPS app origin");

// The page cannot set the extension's token or identity: the content script pulls
// the session itself instead of accepting window.postMessage data.
const webBridgeJs = fs.readFileSync(path.join(__dirname, "web-bridge.js"), "utf8");
assert(!webBridgeJs.includes('addEventListener("message"'), "web-bridge.js does not accept window.postMessage session data");
assert(webBridgeJs.includes('fetch("/api/v1/auth/extension-sync"') && webBridgeJs.includes('action: "saveSessionFromWeb"'), "web-bridge.js fetches the session on the app origin as a content script");

// Prompt text is handed to the Studio in the fragment, which is never sent to the server.
assert(backgroundJs.includes("url.hash = params.toString()"), "openInWebStudio passes prompt text in the URL fragment");
assert(!backgroundJs.includes("url.search = params.toString()"), "openInWebStudio does not put prompt text in the query string");

// -------------------------------------------------------------------
// TEST SUITE 8: P4 Release Hardening (Models, Workspace State, Guarded Undo, A11y, Adapters)
// -------------------------------------------------------------------
console.log("\nTEST SUITE 8: P4 Release Hardening Contracts");

// 1. Model selector, modelLabel formatting, and retired-model 404 copy
assert(popupHtml.includes('id="model-select"'), "popup.html renders #model-select");
assert(popupJs.includes('action: "getCatalogModels"') && popupJs.includes("Auto (Recommended)"), "popup.js populates #model-select from catalog with Auto (Recommended)");
assert(popupJs.includes('selectedModel && selectedModel !== "auto"'), "popup.js omits model when Auto is selected and sends raw model id otherwise");
assert(backgroundJs.includes('requestedModel.toLowerCase() !== "auto"'), "background.js omits model when Auto is selected");
assert(popupJs.includes("Cloud · ${modelDisplay}") || popupJs.includes("`Cloud · ${"), "popup.js formats cloud source with modelLabel");
assert(sidepanelJs.includes("`Cloud · ${"), "sidepanel.js formats cloud source with modelLabel");
assert(contentCode.includes("`Cloud · ${"), "content.js formats cloud source with modelLabel");
const retiredCopy = "This model was retired. Retry with Auto or use On-device.";
assert(popupJs.includes(retiredCopy), "popup.js displays exact retired-model 404 copy");
assert(sidepanelJs.includes(retiredCopy), "sidepanel.js displays exact retired-model 404 copy");
assert(contentCode.includes(retiredCopy), "content.js displays exact retired-model 404 copy");

// 2. Shared workspace-state.js runtime & wiring checks
const wsPath = path.join(__dirname, "lib", "workspace-state.js");
assert(fs.existsSync(wsPath), "extension/lib/workspace-state.js exists");
const wsCode = fs.readFileSync(wsPath, "utf8");
const wsGlobal = {};
const wsModule = { exports: {} };
new Function("global", "module", "exports", wsCode)(wsGlobal, wsModule, wsModule.exports);
const ws = wsModule.exports || wsGlobal.PromptPlusWorkspaceState;
assert(typeof ws.createEmptyState === "function" && typeof ws.bumpRevision === "function", "workspace-state.js exports createEmptyState and bumpRevision");
assert(typeof ws.canApplyUpdate === "function" && typeof ws.canAcceptResult === "function", "workspace-state.js exports canApplyUpdate and canAcceptResult");
assert(typeof ws.migrateLegacyDrafts === "function", "workspace-state.js exports migrateLegacyDrafts");

const baseWs = ws.createEmptyState({ input: "Draft v1", tone: "code", mode: "api", model: "auto" });
const rev1 = ws.bumpRevision(baseWs, { pendingRequestId: "req_1" });
assert(rev1.revision === 1, "bumpRevision increments revision monotonically");
assert(ws.canApplyUpdate(rev1, { baseRevision: 1 }) === true, "canApplyUpdate accepts matching baseRevision");
assert(ws.canApplyUpdate(rev1, { baseRevision: 0 }) === false, "canApplyUpdate rejects stale baseRevision");
assert(ws.canAcceptResult(rev1, 1, "req_1") === true, "canAcceptResult accepts matching revision and pendingRequestId");
const rev2 = ws.bumpRevision(rev1, { input: "Draft v2 edited" });
assert(ws.canAcceptResult(rev2, 1, "req_1") === false, "canAcceptResult rejects late result after draft revision advanced");
const cancelled = ws.bumpRevision(rev1, { pendingRequestId: null });
assert(ws.canAcceptResult(cancelled, 1, "req_1") === false, "canAcceptResult rejects late result after pendingRequestId was cleared");
const migrated = ws.migrateLegacyDrafts(
  { input: "Popup draft", updatedAt: 100 },
  { input: "Panel draft", updatedAt: 200 }
);
assert(migrated.state.input === "Panel draft" && migrated.conflict === false, "migrateLegacyDrafts picks newer draft when timestamps exist");
const conflictMigrated = ws.migrateLegacyDrafts({ input: "Popup draft" }, { input: "Panel draft" });
assert(conflictMigrated.conflict === true && conflictMigrated.recoverable.length === 2, "migrateLegacyDrafts preserves both drafts on timestamp tie/missing");

assert(popupHtml.includes("lib/workspace-state.js"), "popup.html loads lib/workspace-state.js");
assert(sidepanelHtml.includes("lib/workspace-state.js"), "sidepanel.html loads lib/workspace-state.js");
assert(backgroundJs.includes('request.action === "getWorkspaceState"') && backgroundJs.includes('request.action === "updateWorkspaceState"') && backgroundJs.includes('request.action === "handoffToPanel"'), "background.js handles getWorkspaceState, updateWorkspaceState, and handoffToPanel");

// 3. Guarded Undo in content.js
assert(contentCode.includes("Newer edits preserved"), "content.js renders 'Newer edits preserved' when Undo is blocked by newer typing");
assert(contentCode.includes("pp-preview-copy-original"), "content.js offers #pp-preview-copy-original fallback when Undo is guarded");
assert(contentCode.includes("getText(input) !== applied"), "content.js checks getText(input) !== applied before overwriting on Undo");

// 4. Narrow width (320px) & prefers-reduced-motion checks
assert(contentCode.includes("pp-dock-tight") && contentCode.includes("availableWidth <= 320"), "content.js toggles .pp-dock-tight at <= 320px");
assert(popupHtml.includes("@media (prefers-reduced-motion: reduce)"), "popup.html respects prefers-reduced-motion");
assert(sidepanelHtml.includes("@media (prefers-reduced-motion: reduce)"), "sidepanel.html respects prefers-reduced-motion");
assert(contentCode.includes("@media (prefers-reduced-motion: reduce)"), "content.js respects prefers-reduced-motion");

// 5. All 6 in-page adapters host detect() + mock DOM extraction + web-bridge/background contracts
const adapterContracts = [
  {
    file: "chatgpt.js",
    host: "chatgpt.com",
    wrongHost: "example.com",
    inputSelector: "#prompt-textarea",
    inputText: "Explain React Server Components",
    turnEls: [
      { attr: { "data-message-author-role": "user" }, text: "Hello GPT" },
      { attr: { "data-message-author-role": "assistant" }, text: "Hi there" },
    ],
  },
  {
    file: "claude.js",
    host: "claude.ai",
    wrongHost: "chatgpt.com",
    inputSelector: "div[contenteditable='true'].ProseMirror",
    inputText: "Review this TypeScript type",
    turnEls: [
      { attr: {}, className: "UserMessage", text: "Hello Claude" },
      { attr: {}, className: "font-claude-message", text: "Happy to help" },
    ],
  },
  {
    file: "gemini.js",
    host: "gemini.google.com",
    wrongHost: "claude.ai",
    inputSelector: "rich-textarea .ql-editor",
    inputText: "Summarize this PDF",
    turnEls: [
      { tagName: "USER-QUERY", className: "user-query-container", text: "Hello Gemini" },
      { tagName: "MODEL-RESPONSE", className: "model-response-container", text: "Here is the summary" },
    ],
  },
  {
    file: "deepseek.js",
    host: "chat.deepseek.com",
    wrongHost: "gemini.google.com",
    inputSelector: "textarea#chat-input",
    inputText: "Optimize SQL query",
    turnEls: [
      { className: "chat-message user", text: "Hello DeepSeek" },
      { className: "chat-message assistant", text: "Query plan looks good" },
    ],
  },
  {
    file: "grok.js",
    host: "grok.com",
    wrongHost: "chat.deepseek.com",
    inputSelector: "textarea[placeholder*='Ask Grok']",
    inputText: "Analyze market trend",
    turnEls: [
      { className: "message-row user", text: "Hello Grok" },
      { className: "message-row", text: "Here is the analysis" },
    ],
  },
  {
    file: "perplexity.js",
    host: "www.perplexity.ai",
    wrongHost: "grok.com",
    inputSelector: "textarea[placeholder*='Ask anything']",
    inputText: "Cite recent papers",
    turnEls: [
      { className: "border-borderMain query", text: "Hello Perplexity" },
      { className: "answer-wrapper", text: "According to recent sources" },
    ],
  },
];

for (const c of adapterContracts) {
  const code = fs.readFileSync(path.join(__dirname, "adapters", c.file), "utf8");
  const mod = { exports: {} };
  global.window = { location: { hostname: c.host, pathname: "/", search: "" } };
  global.document = {
    querySelector: (sel) => {
      if (sel.includes(c.inputSelector.split(",")[0].trim()) || sel.includes("textarea") || sel.includes("contenteditable")) {
        return { value: c.inputText, innerText: c.inputText };
      }
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes("message") || sel.includes("user-query") || sel.includes("border-borderMain") || sel.includes("chat-message") || sel.includes("response")) {
        return c.turnEls.map((t) => ({
          tagName: t.tagName || "DIV",
          className: t.className || "",
          innerText: t.text,
          textContent: t.text,
          getAttribute: (k) => (t.attr && t.attr[k]) || null,
          querySelector: () => null,
          closest: () => null,
        }));
      }
      return [];
    },
  };
  new Function("global", "module", "exports", code)(global.window, mod, mod.exports);
  const adapter = mod.exports;
  assert(adapter.detect() === true, `Adapter ${c.file} detect() returns true for ${c.host}`);
  global.window.location.hostname = c.wrongHost;
  assert(adapter.detect() === false, `Adapter ${c.file} detect() returns false for ${c.wrongHost}`);
  assert(adapter.getPromptInput() === c.inputText, `Adapter ${c.file} getPromptInput() reads mock DOM input`);
  const extractedTurns = adapter.getConversationTurns();
  assert(extractedTurns.length === 2 && extractedTurns[0].role === "user" && extractedTurns[1].role === "assistant", `Adapter ${c.file} getConversationTurns() extracts user + assistant turns`);
}

assert(webBridgeJs.includes("promptplus:extension_ready") && webBridgeJs.includes("promptplus:request_sync") && webBridgeJs.includes("if (!data?.authenticated) return;"), "web-bridge.js announces extension_ready, listens for request_sync, and guards unauthenticated responses");
assert(backgroundJs.includes('request.action === "getCatalogModels"') && backgroundJs.includes('request.action === "saveSessionFromWeb"') && backgroundJs.includes("isTrustedWebSender(sender)"), "background.js handles catalog and trusted web-bridge session actions");

// -------------------------------------------------------------------
// SUMMARY
// -------------------------------------------------------------------
console.log("\n==================================================");
console.log(`TOTAL TESTS:  ${totalTests}`);
console.log(`PASSED TESTS: ${passedTests}`);
console.log(`FAILED TESTS: ${failedTests}`);
console.log("==================================================\n");

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log("All structural checks passed. Run browser regressions and the live-site release checklist separately.\n");
  process.exit(0);
}
