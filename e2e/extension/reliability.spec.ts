import { chromium, expect, test, type BrowserContext, type Worker } from "@playwright/test";
import path from "node:path";
import { readFileSync } from "node:fs";
import vm from "node:vm";

type Snapshot = { pp_token_session_v1: { tokens: [number, { conversationTokens: number; conversationId: string }][] } };
let context: BrowserContext;
let worker: Worker;
let extensionId: string;
test.beforeEach(async () => {
  const extensionPath = path.resolve("extension");
  context = await chromium.launchPersistentContext("", { channel: "chromium", headless: true, args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`] });
  await context.route("https://prompt-plus-three.vercel.app/**", (route) => route.fulfill({ status: 503, body: "offline fixture" }));
  worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  extensionId = new URL(worker.url()).host;
});
test.afterEach(async () => { await context?.close(); });

for (const editor of ["textarea", "contenteditable"]) {
  test(`inserts into ${editor} without submitting, and survives a worker restart`, async () => {
    await context.route("https://chatgpt.com/**", (route) => route.fulfill({ contentType: "text/html", body: `<html><body><main><div data-message-author-role="user">A visible message</div><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'">${editor === "textarea" ? '<textarea id="prompt-textarea"></textarea>' : '<div id="prompt-textarea" contenteditable="true" role="textbox"></div>'}<button type="submit">Send</button></form></main></body></html>` }));
    const page = await context.newPage();
    await page.goto("https://chatgpt.com/c/fixture-one");
    await expect(page.locator(".pp-unified-dock")).toBeVisible();
    const tabId = await worker.evaluate(`chrome.tabs.query({}).then(tabs => tabs.find(t => t.url.includes('/c/fixture-one')).id)`);
    const result = await worker.evaluate(`chrome.tabs.sendMessage(${tabId}, {action:'injectEnhanced', enhanced:'Preserve this prompt'})`) as { success: boolean };
    expect(result.success).toBe(true);
    await expect(page.getByRole("dialog", { name: "Review enhancement" })).toBeVisible();
    await expect(page.locator("#pp-preview-tokens")).toContainText("Estimated tokens: 0 →");
    // Tab moves focus into the panel normally; it must never apply the change.
    await page.keyboard.press("Tab");
    await expect(page.locator("#pp-preview-accept")).toBeFocused();
    if (editor === "textarea") await expect(page.locator("#prompt-textarea")).toHaveValue("");
    else await expect(page.locator("#prompt-textarea")).toHaveText("");
    await page.locator("#pp-preview-accept").click();
    if (editor === "textarea") await expect(page.locator("#prompt-textarea")).toHaveValue("Preserve this prompt");
    else await expect(page.locator("#prompt-textarea")).toHaveText("Preserve this prompt");
    await expect(page.locator("body")).not.toHaveAttribute("data-submitted", "yes");
    await expect.poll(() => worker.evaluate(`chrome.storage.session.get('pp_token_session_v1').then(x => x.pp_token_session_v1?.tokens.length || 0)`)).toBe(1);
    const snapshot = await worker.evaluate(`chrome.storage.session.get('pp_token_session_v1')`) as Snapshot;
    expect(JSON.stringify(snapshot)).not.toContain("A visible message");
    expect(JSON.stringify(snapshot)).not.toContain("Preserve this prompt");
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    const cdp = await context.newCDPSession(page);
    await cdp.send("ServiceWorker.enable");
    await cdp.send("ServiceWorker.stopAllWorkers");
    // Extension messaging wakes the worker again; persisted counters must survive.
    await popup.evaluate(`chrome.runtime.sendMessage({action:'getHealthStatus'})`);
    const recovered = await popup.evaluate(`chrome.storage.session.get('pp_token_session_v1')`) as Snapshot;
    const before = snapshot.pp_token_session_v1.tokens[0][1];
    const after = recovered.pp_token_session_v1.tokens[0][1];
    expect(after.conversationTokens).toBe(before.conversationTokens);
    expect(after.conversationId).toBe(before.conversationId);
    await popup.evaluate(`chrome.tabs.update(${tabId}, {active: true})`);
    const restored = await popup.evaluate(`chrome.runtime.sendMessage({action:'getTokenState'})`) as { data: { conversationTokens: number } };
    expect(restored.data.conversationTokens).toBe(before.conversationTokens);
    // SPA navigation must discard state belonging to the previous conversation.
    await page.evaluate(() => { history.pushState({}, "", "/c/fixture-two"); window.dispatchEvent(new PopStateEvent("popstate")); });
    await expect.poll(() => popup.evaluate(`chrome.storage.session.get('pp_token_session_v1').then(x => x.pp_token_session_v1.tokens[0]?.[1]?.conversationId ?? null)`)).not.toBe(before.conversationId);
    await page.close();
    await expect.poll(() => popup.evaluate(`chrome.storage.session.get('pp_token_session_v1').then(x => x.pp_token_session_v1.tokens.length)`)).toBe(0);
  });
}

test("keeps the dock under the chat input, with no drag", async () => {
  await context.route("https://chatgpt.com/**", (route) => route.fulfill({ contentType: "text/html", body: `<html><body><main style="height:200px"></main><form><textarea id="prompt-textarea"></textarea><button type="submit">Send</button></form></body></html>` }));
  const page = await context.newPage();
  await page.goto("https://chatgpt.com/c/pinned");
  const dock = page.locator(".pp-unified-dock");
  await expect(dock).toBeVisible();
  const dockBox = (await dock.boundingBox())!;
  const composerBox = (await page.locator("form").boundingBox())!;
  // 8px under the composer's bottom edge, and centred on the composer.
  expect(Math.abs(dockBox.y - (composerBox.y + composerBox.height + 8))).toBeLessThanOrEqual(1);
  expect(Math.abs(dockBox.x + dockBox.width / 2 - (composerBox.x + composerBox.width / 2))).toBeLessThanOrEqual(1);
  // Dragging the pill's own padding (the old drag origin) must not move it now.
  await page.mouse.move(dockBox.x + dockBox.width / 2, dockBox.y + dockBox.height - 2);
  await page.mouse.down();
  await page.mouse.move(dockBox.x + dockBox.width / 2 + 140, dockBox.y - 90, { steps: 5 });
  await page.mouse.up();
  const after = (await dock.boundingBox())!;
  expect(Math.abs(after.x - dockBox.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.y - dockBox.y)).toBeLessThanOrEqual(1);
  // The composer growing must carry the dock with it, not leave it stranded.
  await page.locator("#prompt-textarea").evaluate((el) => { (el as HTMLElement).style.height = "160px"; });
  await expect.poll(async () => {
    const d = (await dock.boundingBox())!;
    const c = (await page.locator("form").boundingBox())!;
    return Math.round(Math.abs(d.y - (c.y + c.height + 8)));
  }).toBeLessThanOrEqual(1);
});

test("clears the whole composer box, not just the input wrapper", async () => {
  // The shape real hosts use: the editable area sits alone in its own wrapper, with
  // the attachment tray and the toolbar as siblings below it inside the composer.
  await context.route("https://chatgpt.com/**", (route) => route.fulfill({
    contentType: "text/html",
    body: `<html><body><main style="height:120px"></main>
      <div id="composer" style="border-radius:14px; background:#1f1f1f; padding:8px; width:640px; margin-left:8px;">
        <div style="height:64px"><textarea id="prompt-textarea" style="width:100%; height:40px"></textarea></div>
        <div style="height:40px">report.pdf</div>
        <button type="submit">Send</button>
      </div></body></html>`,
  }));
  const page = await context.newPage();
  await page.goto("https://chatgpt.com/c/tray");
  const dock = page.locator(".pp-unified-dock");
  await expect(dock).toBeVisible();
  const dockBox = (await dock.boundingBox())!;
  const composerBox = (await page.locator("#composer").boundingBox())!;
  const inputBox = (await page.locator("#prompt-textarea").boundingBox())!;
  // Anchored to the composer, not to the input's own wrapper...
  expect(Math.abs(dockBox.y - (composerBox.y + composerBox.height + 8))).toBeLessThanOrEqual(1);
  // ...so it never covers the input or the attachment tray.
  expect(dockBox.y).toBeGreaterThanOrEqual(inputBox.y + inputBox.height);
  expect(dockBox.y).toBeGreaterThanOrEqual(composerBox.y + composerBox.height);
});

test("hands a saved chat context from one chatbot to another without submitting", async () => {
  const composer = (editor: string) => editor === "textarea"
    ? `<textarea id="prompt-textarea"></textarea>`
    : `<div id="prompt-textarea" contenteditable="true" role="textbox" style="min-height:40px"></div>`;
  const form = (editor: string) => `<form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'">${composer(editor)}<button type="submit">Send</button></form>`;
  await context.route("https://chatgpt.com/**", (route) => route.fulfill({
    contentType: "text/html",
    body: `<html><body><main><div data-message-author-role="user">Plan my trip to Kyoto</div><div data-message-author-role="assistant">Start with the temples in Higashiyama.</div></main>${form("textarea")}</body></html>`,
  }));
  await context.route("https://claude.ai/**", (route) => route.fulfill({
    contentType: "text/html",
    body: `<html><body><main>${form("contenteditable")}</main></body></html>`,
  }));

  const source = await context.newPage();
  await source.goto("https://chatgpt.com/c/handoff");
  await expect(source.locator(".pp-unified-dock")).toBeVisible();
  await source.locator("#pp-dock-context-btn").click();
  const sourceMenu = source.locator("#pp-dock-menu");
  await expect(sourceMenu).toBeVisible();
  await expect(sourceMenu).toContainText("2 visible messages");
  await source.locator("#pp-ctx-save").click();
  // The menu reports what was stored, and the store holds exactly those turns.
  await expect(sourceMenu).toContainText("Saved: ChatGPT (GPT-4o) · 2 visible messages");
  const stored = await worker.evaluate("chrome.storage.local.get('pp_chat_context_v1').then(r => r.pp_chat_context_v1)") as { turns: { role: string; text: string }[] };
  expect(stored.turns).toHaveLength(2);
  expect(stored.turns[0]).toMatchObject({ role: "user", text: "Plan my trip to Kyoto" });
  expect(stored.turns[1]).toMatchObject({ role: "assistant", text: "Start with the temples in Higashiyama." });

  const target = await context.newPage();
  await target.goto("https://claude.ai/new");
  const input = target.locator("#prompt-textarea");
  await expect(target.locator(".pp-unified-dock")).toBeVisible();
  await target.locator("#pp-dock-context-btn").click();
  const targetMenu = target.locator("#pp-dock-menu");
  await expect(targetMenu).toContainText("no visible messages");
  await expect(targetMenu).toContainText("Saved: ChatGPT (GPT-4o)");
  await target.locator("#pp-ctx-load").click();
  const dialog = target.getByRole("dialog", { name: "Review context transfer" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Saved context from ChatGPT (GPT-4o) · 2 visible messages");
  await expect(dialog.locator("#pp-preview-tokens")).toContainText("Estimated tokens: 0 →");
  // Review first: clicking Load must not touch the composer.
  await expect(input).toHaveText("");
  await dialog.locator("#pp-preview-accept").click();
  await expect(input).toContainText("Plan my trip to Kyoto");
  await expect(input).toContainText("Start with the temples in Higashiyama.");
  await expect(input).toContainText("Text visible in that tab only");
  await expect(target.locator("body")).not.toHaveAttribute("data-submitted", "yes");
  // The insert is reversible. The panel renames itself once applied, so target it by id.
  await target.locator("#pp-enhancement-preview #pp-preview-undo").click();
  await expect(input).toHaveText("");
  await target.close();
  await source.close();
});

test("moves the same chat context from the popup, onto the other chatbot", async () => {
  await context.route("https://chatgpt.com/**", (route) => route.fulfill({
    contentType: "text/html",
    body: `<html><body><main><div data-message-author-role="user">Plan my trip to Kyoto</div><div data-message-author-role="assistant">Start with the temples in Higashiyama.</div></main><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'"><textarea id="prompt-textarea"></textarea><button type="submit">Send</button></form></body></html>`,
  }));
  await context.route("https://claude.ai/**", (route) => route.fulfill({
    contentType: "text/html",
    body: `<html><body><main><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'"><div id="prompt-textarea" contenteditable="true" role="textbox" style="min-height:40px"></div><button type="submit">Send</button></form></main></body></html>`,
  }));

  const source = await context.newPage();
  await source.goto("https://chatgpt.com/c/popup-handoff");
  await expect(source.locator(".pp-unified-dock")).toBeVisible();
  const sourceTab = await worker.evaluate(`chrome.tabs.query({}).then(tabs => tabs.find(t => t.url.includes('/c/popup-handoff')).id)`);

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.evaluate(`chrome.tabs.update(${sourceTab}, {active: true})`);
  await popup.locator("#tab-btn-context").click();
  await expect(popup.locator("#chat-context-this")).toContainText("2 visible");
  await popup.locator("#chat-context-save-btn").click();
  await expect(popup.locator("#chat-context-saved")).toContainText("2 messages");
  const stored = await worker.evaluate("chrome.storage.local.get('pp_chat_context_v1').then(r => r.pp_chat_context_v1)") as { turns: { role: string; text: string }[]; platformName: string };
  expect(stored.turns).toHaveLength(2);
  expect(stored.turns[0]).toMatchObject({ role: "user", text: "Plan my trip to Kyoto" });
  expect(stored.platformName).toContain("ChatGPT");

  const target = await context.newPage();
  await target.goto("https://claude.ai/new");
  await expect(target.locator(".pp-unified-dock")).toBeVisible();
  const targetTab = await worker.evaluate(`chrome.tabs.query({}).then(tabs => tabs.find(t => t.url.includes('claude.ai/new')).id)`);
  await popup.evaluate(`chrome.tabs.update(${targetTab}, {active: true})`);
  // Re-read the panel: the tab it acts on changed.
  await popup.locator("#tab-btn-enhance").click();
  await popup.locator("#tab-btn-context").click();
  await expect(popup.locator("#chat-context-this")).toContainText("no messages");
  await expect(popup.locator("#chat-context-insert-btn")).toBeEnabled();
  await popup.locator("#chat-context-insert-btn").click();

  const input = target.locator("#prompt-textarea");
  const dialog = target.getByRole("dialog", { name: "Review context transfer" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Saved context from ChatGPT");
  // The popup asks for a review, so nothing reaches the composer until it is applied.
  await expect(input).toHaveText("");
  await dialog.locator("#pp-preview-accept").click();
  await expect(input).toContainText("Plan my trip to Kyoto");
  await expect(input).toContainText("Start with the temples in Higashiyama.");
  await expect(target.locator("body")).not.toHaveAttribute("data-submitted", "yes");
  await target.close();
  await source.close();
});

test("popup compiles locally and copies when insertion is unavailable", async () => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => { document.body.dataset.copied = text; } } });
  });
  await popup.locator("#advanced-tools-toggle").click();
  await popup.locator("#mode-device").click();
  await popup.locator("#input").fill("Write a concise project update");
  await popup.locator("#enhance-btn").click();
  await expect(popup.locator("#result-body")).not.toHaveText("");
  // The popup tab has no content-script insertion listener: the real messaging call fails.
  await popup.locator("#use-btn").click();
  await expect(popup.locator("body")).toHaveAttribute("data-copied", /project update/i);
  await expect(popup.locator("#use-btn")).toHaveText("Copied to Clipboard");
  await popup.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("denied"); } } }); });
  await popup.locator("#copy-btn").click();
  await expect(popup.getByText("Clipboard unavailable. Select and copy the result manually.")).toBeVisible();
});

for (const editor of ["textarea", "contenteditable"]) {
  test(`reviews engine changes in ${editor}, rejects safely, and prevents stale acceptance`, async () => {
    await context.route("https://chatgpt.com/**", route => route.fulfill({ contentType: "text/html", body: `<html><body><main><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'">${editor === "textarea" ? '<textarea id="prompt-textarea"></textarea>' : '<div id="prompt-textarea" contenteditable="true" role="textbox"></div>'}<button type="submit">Send</button></form></main></body></html>` }));
    await context.route("https://prompt-plus-three.vercel.app/api/v1/extension/enhance", route => route.fulfill({ json: { enhanced: "Write a concise project update for the team.", provider: "openai", model: "gpt-4o-mini", modelLabel: "GPT-4o mini", source: "cloud" } }));
    await worker.evaluate(`chrome.storage.local.set({ pp_popup_draft: { mode: "api" } })`);
    const page = await context.newPage();
    await page.goto("https://chatgpt.com/c/preview");
    const input = page.locator("#prompt-textarea");
    const read = () => editor === "textarea" ? input.inputValue() : input.innerText();
    await expect(page.locator("#pp-dock-enhance")).toBeVisible();
    await input.fill("Write a project update");
    await page.locator("#pp-dock-enhance").click();
    const dialog = page.getByRole("dialog", { name: "Review enhancement" });
    await expect(dialog).toBeVisible();
    expect(await read()).toBe("Write a project update");
    await expect(dialog).toContainText("Cloud · GPT-4o mini");
    await expect(dialog.locator("ins").first()).toContainText("concise");
    // The original survives verbatim inside the compiled output, so the diff must
    // report additions only — nothing from the input was removed.
    await expect(dialog.locator("del")).toHaveCount(0);
    await expect(dialog.locator('[data-preview="original"]')).toHaveText("Write a project update");
    // The diff carries text labels, so "changed" is not colour-only.
    await expect(dialog.locator("#pp-preview-legend")).toContainText("Removed");
    await expect(dialog.locator("#pp-preview-legend")).toContainText("Added");
    const tokenizerContext = { PromptPlusTokenizer: undefined as undefined | { countTokens: (text: string) => number } };
    vm.runInNewContext(readFileSync("extension/lib/tokenizer.js", "utf8"), tokenizerContext);
    const counts = ["Write a project update", "Write a concise project update for the team."].map(text => tokenizerContext.PromptPlusTokenizer!.countTokens(text));
    await expect(dialog.locator("#pp-preview-tokens")).toHaveText(`Estimated tokens: ${counts[0]} → ${counts[1]} (+${counts[1] - counts[0]})`);
    await page.screenshot({ path: test.info().outputPath(`extension-preview-${editor}.png`) });
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    expect(await read()).toBe("Write a project update");
    await page.locator("#pp-dock-enhance").click();
    await expect(dialog).toBeVisible();
    await input.fill("My newer draft");
    await dialog.locator("#pp-preview-accept").click();
    expect(await read()).toBe("My newer draft");
    await expect(dialog).not.toBeVisible();
    await expect(page.locator("body")).not.toHaveAttribute("data-submitted", "yes");
    // Applying is reversible, and Undo is guarded by the same stale-edit check.
    await page.locator("#pp-dock-enhance").click();
    await expect(dialog).toBeVisible();
    await dialog.locator("#pp-preview-accept").click();
    const applied = page.locator("#pp-enhancement-preview");
    await expect(applied.locator("#pp-preview-undo")).toBeVisible();
    await applied.locator("#pp-preview-undo").click();
    expect(await read()).toBe("My newer draft");
    await expect(page.locator("#pp-enhancement-preview")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveAttribute("data-submitted", "yes");
  });
}

test("detects API provider from key prefix, saves masked metadata, and routes explicit provider", async () => {
  let capturedAuthHeader: string | undefined;
  let capturedDirectPayload: Record<string, unknown> | null = null;
  let backendEnhanceCalls = 0;
  await context.route("https://prompt-plus-three.vercel.app/api/v1/extension/enhance", async (route) => {
    backendEnhanceCalls++;
    await route.fulfill({ status: 500, json: { error: "BYOK should call provider directly" } });
  });
  await context.route("https://openrouter.ai/api/v1/chat/completions", async (route) => {
    capturedAuthHeader = route.request().headers()["authorization"];
    capturedDirectPayload = route.request().postDataJSON();
    await route.fulfill({
      json: { choices: [{ message: { content: "Explicit provider enhanced prompt." } }] },
    });
  });

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.locator("#tab-btn-settings").click();
  await popup.locator("#custom-api-key-input").fill("sk-ant-api03-testkey1234");
  await expect(popup.locator("#detected-provider-badge")).toContainText("Anthropic");
  await expect(popup.locator("#provider-select")).toHaveValue("auto");

  // Override provider explicitly before saving and verify masked metadata is stored/displayed.
  await popup.locator("#provider-select").selectOption("openrouter");
  await popup.locator("#save-key-btn").click();
  await expect(popup.locator("#stored-key-masked")).toContainText("1234");
  await expect(popup.locator("#detected-provider-badge")).toContainText("OpenRouter");

  await popup.locator("#tab-btn-enhance").click();
  await popup.locator("#mode-api").click();
  await popup.locator("#input").fill("Test explicit provider routing");
  await popup.locator("#enhance-btn").click();
  await expect(popup.locator("#result-body")).toContainText("Explicit provider enhanced prompt.");
  expect(backendEnhanceCalls).toBe(0);
  expect(capturedDirectPayload).not.toBeNull();
  expect(capturedAuthHeader).toBe("Bearer sk-ant-api03-testkey1234");
});

test("device mode never falls back to cloud endpoints", async () => {
  let cloudRequests = 0;
  await context.route("https://prompt-plus-three.vercel.app/api/v1/extension/enhance", async (route) => {
    cloudRequests++;
    await route.fulfill({ status: 500, json: { error: "Should not be called" } });
  });
  await context.route("https://prompt-plus-three.vercel.app/api/v2/extension/optimize", async (route) => {
    cloudRequests++;
    await route.fulfill({ status: 500, json: { error: "Should not be called" } });
  });

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.locator("#mode-device").click();
  await popup.locator("#input").fill("Explain sliding window rate limiting");
  await popup.locator("#enhance-btn").click();

  await expect(popup.locator("#result-body")).not.toHaveText("");
  await expect(popup.locator("#result-body")).toContainText("Explain sliding window rate limiting");
  expect(cloudRequests).toBe(0);
});

test("sends activeContext rules in cloud enhancement", async () => {
  let capturedPayload: Record<string, unknown> | null = null;
  await context.route("https://prompt-plus-three.vercel.app/api/v1/extension/enhance", async (route) => {
    capturedPayload = route.request().postDataJSON();
    await route.fulfill({
      json: { enhanced: "Context-aware enhanced prompt.", provider: "openai", model: "gpt-4o-mini", modelLabel: "GPT-4o mini", source: "cloud" },
    });
  });

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.locator("#tab-btn-context").click();
  const firstRuleToggle = popup.locator("#context-vault-list .rule-toggle").first();
  await expect(firstRuleToggle).toBeVisible();
  if (!(await firstRuleToggle.isChecked())) {
    await firstRuleToggle.check();
  }

  await popup.locator("#tab-btn-enhance").click();
  await popup.locator("#mode-api").click();
  await popup.locator("#input").fill("Write an API handler");
  await popup.locator("#enhance-btn").click();

  await expect(popup.locator("#result-body")).toContainText("Context-aware enhanced prompt.");
  expect(capturedPayload).not.toBeNull();
  expect(Array.isArray(capturedPayload!.activeContext)).toBe(true);
  expect((capturedPayload!.activeContext as string[]).length).toBeGreaterThan(0);
});

test("cloud save sends Authorization Bearer token", async () => {
  let capturedAuthHeader: string | undefined;
  await context.route("https://prompt-plus-three.vercel.app/api/v1/extension/save-prompt", async (route) => {
    capturedAuthHeader = route.request().headers()["authorization"];
    await route.fulfill({ json: { success: true, data: { id: "saved-1" } } });
  });

  await worker.evaluate(`chrome.storage.local.set({ pp_web_session: { authenticated: true, extensionToken: "ext-bearer-test-token", user: { name: "Ada" }, recentPrompts: [] } })`);

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.locator("#mode-device").click();
  await popup.locator("#input").fill("Save this prompt to my cloud library");
  await popup.locator("#enhance-btn").click();
  await expect(popup.locator("#save-cloud-btn")).toBeVisible();
  await popup.locator("#save-cloud-btn").click();
  await expect(popup.locator("#save-cloud-btn-label")).toContainText("Saved");
  expect(capturedAuthHeader).toBe("Bearer ext-bearer-test-token");
});

test("renders real recentPrompts in Library History without default savedBlocks or fake 100 quota meter", async () => {
  await context.route("https://prompt-plus-three.vercel.app/api/v1/auth/extension-sync", async (route) => {
    await route.fulfill({
      json: {
        authenticated: true,
        extensionToken: "ext-sync-token",
        user: { name: "Ada Lovelace" },
        recentPrompts: [
          {
            id: "prompt-real-1",
            title: "Real Cloud Prompt",
            enhancedText: "Always validate inputs with Zod.",
            category: "Engineering",
            createdAt: "2026-12-04T00:00:00.000Z",
          },
        ],
      },
    });
  });

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(popup.locator("body")).not.toContainText("/ 100");
  await expect(popup.locator("#quota-used")).toHaveCount(0);
  await expect(popup.locator("#quota-limit")).toHaveCount(0);

  await popup.locator("#tab-btn-library").click();
  await popup.locator("#lib-tab-history").click();
  await expect(popup.locator("#cloud-prompts-list")).toContainText("Real Cloud Prompt");
});

test("model selector sends Auto vs raw model id, displays modelLabel in Cloud source, and handles retired-model 404", async () => {
  const seenBackendPayloads: Record<string, unknown>[] = [];
  const seenOpenAiPayloads: Record<string, unknown>[] = [];
  let openAiCallCount = 0;

  await context.route("https://prompt-plus-three.vercel.app/api/v1/extension/enhance", async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    seenBackendPayloads.push(body);
    await route.fulfill({
      json: {
        enhanced: "Auto-routed cloud prompt.",
        provider: "openai",
        model: "gpt-4o-mini",
        modelLabel: "GPT-4o mini",
        source: "cloud",
      },
    });
  });

  await context.route("https://api.openai.com/v1/chat/completions", async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    seenOpenAiPayloads.push(body);
    openAiCallCount++;
    if (openAiCallCount === 1) {
      await route.fulfill({
        status: 404,
        json: {
          error: { message: "Model is no longer available" },
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        choices: [{ message: { content: "Retried with Auto prompt." } }],
      },
    });
  });

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);

  // 1. Default Auto without BYOK calls Prompt+ Cloud, omits `model`, and formats `Cloud · <modelLabel>`
  await popup.locator("#mode-api").click();
  await popup.locator("#input").fill("Draft a release checklist");
  await popup.locator("#enhance-btn").click();
  await expect(popup.locator("#result-source-line")).toContainText("Cloud · GPT-4o mini");
  expect(seenBackendPayloads).toHaveLength(1);
  expect(seenBackendPayloads[0].model).toBeUndefined();

  // 2. With BYOK saved, selecting a specific model calls provider directly and retired-model 404 shows exact copy + Retry with Auto
  await popup.locator("#back-to-edit-btn").click();
  await popup.locator("#tab-btn-settings").click();
  await popup.locator("#custom-api-key-input").fill("sk-proj-testkey9999");
  await popup.locator("#save-key-btn").click();
  const modelSelect = popup.locator("#model-select");
  const specificValue = await modelSelect.evaluate((sel) => {
    const select = sel as HTMLSelectElement;
    const opt = Array.from(select.options).find((o) => o.value && o.value !== "auto");
    return opt ? opt.value : "";
  });
  expect(specificValue).not.toBe("");
  await modelSelect.selectOption(specificValue);

  await popup.locator("#tab-btn-enhance").click();
  await popup.locator("#enhance-btn").click();
  await expect(popup.locator("#cloud-error-banner")).toBeVisible();
  expect(seenOpenAiPayloads).toHaveLength(1);
  expect(seenOpenAiPayloads[0].model).toBeTruthy();
  await expect(popup.locator("#cloud-error-text")).toHaveText("This model was retired. Retry with Auto or use On-device.");
  await expect(popup.locator("#cloud-retry-btn")).toHaveText("Retry with Auto");

  // 3. Clicking Retry with Auto resets model to auto and retries with default OpenAI Auto model
  await popup.locator("#cloud-retry-btn").click();
  await expect(popup.locator("#result-source-line")).toContainText("Cloud · gpt-4o-mini");
  expect(seenOpenAiPayloads).toHaveLength(2);
  expect(seenOpenAiPayloads[1].model).toBe("gpt-4o-mini");
});

test("hands off popup draft to sidepanel unchanged and rejects late results after edit", async () => {
  let releaseDelayedResponse!: () => void;
  const delayedGate = new Promise<void>((resolve) => {
    releaseDelayedResponse = resolve;
  });

  await context.route("https://prompt-plus-three.vercel.app/api/v1/extension/enhance", async (route) => {
    await delayedGate;
    await route.fulfill({
      json: {
        enhanced: "Stale late server result that must be rejected.",
        provider: "openai",
        model: "gpt-4o",
        modelLabel: "GPT-4o",
        source: "cloud",
      },
    });
  });

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.locator("#mode-api").click();
  await popup.locator("#input").fill("Shared draft for panel handoff");
  await expect.poll(() =>
    worker.evaluate("chrome.storage.local.get('pp_workspace_state').then(r => r.pp_workspace_state?.input || '')")
  ).toBe("Shared draft for panel handoff");

  // Open sidepanel and verify the popup draft arrives unchanged
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  await expect(panel.locator("#input")).toHaveValue("Shared draft for panel handoff");

  // Start an in-flight cloud request in popup, then edit input before response returns
  await popup.locator("#enhance-btn").click();
  await expect.poll(() =>
    worker.evaluate("chrome.storage.local.get('pp_workspace_state').then(r => Boolean(r.pp_workspace_state?.pendingRequestId))")
  ).toBe(true);

  await popup.locator("#input").fill("Newer user edit while request is in flight");
  await expect.poll(() =>
    worker.evaluate("chrome.storage.local.get('pp_workspace_state').then(r => r.pp_workspace_state?.input || '')")
  ).toBe("Newer user edit while request is in flight");

  releaseDelayedResponse();
  await popup.waitForTimeout(250);
  // Edited draft must stay intact and late result must not appear
  await expect(popup.locator("#input")).toHaveValue("Newer user edit while request is in flight");
  await expect(popup.locator("#panel-result")).toBeHidden();
  await panel.close();
  await popup.close();
});

for (const editor of ["textarea", "contenteditable"]) {
  test(`guarded Undo in ${editor} preserves newer user typing with copy-original fallback`, async () => {
    await context.route("https://chatgpt.com/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<html><body><main><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'">${
          editor === "textarea"
            ? '<textarea id="prompt-textarea"></textarea>'
            : '<div id="prompt-textarea" contenteditable="true" role="textbox" style="min-height:40px"></div>'
        }<button type="submit">Send</button></form></main></body></html>`,
      })
    );
    await context.route("https://prompt-plus-three.vercel.app/api/v1/extension/enhance", (route) =>
      route.fulfill({
        json: { enhanced: "Enhanced prompt text", provider: "openai", model: "gpt-4o-mini", modelLabel: "GPT-4o mini", source: "cloud" },
      })
    );
    await worker.evaluate("chrome.storage.local.set({ pp_popup_draft: { mode: 'api' } })");

    const page = await context.newPage();
    await page.goto("https://chatgpt.com/c/guarded-undo");
    const input = page.locator("#prompt-textarea");
    const read = () => (editor === "textarea" ? input.inputValue() : input.innerText());

    await input.fill("Original user prompt");
    await page.locator("#pp-dock-enhance").click();
    const dialog = page.getByRole("dialog", { name: "Review enhancement" });
    await expect(dialog).toBeVisible();
    await dialog.locator("#pp-preview-accept").click();
    expect(await read()).toBe("Enhanced prompt text");

    // User types newer text after accepting
    await input.fill("Enhanced prompt text + newer user typing");
    await page.locator("#pp-enhancement-preview #pp-preview-undo").click();

    // Newer typing must NEVER be overwritten; copy-original fallback is offered
    expect(await read()).toBe("Enhanced prompt text + newer user typing");
    await expect(page.locator("#pp-enhancement-preview")).toContainText("Newer edits preserved");
    await expect(page.locator("#pp-preview-copy-original")).toBeVisible();
    await page.close();
  });
}

test("supports keyboard/focus, 320px narrow width, 200% zoom, and prefers-reduced-motion", async () => {
  await context.route("https://chatgpt.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<html><body style="margin:0"><main style="height:100px"></main><form style="width:280px;margin:8px"><textarea id="prompt-textarea" style="width:100%"></textarea></form></body></html>`,
    })
  );

  // 1. Narrow 320px viewport on chatgpt.com triggers .pp-dock-tight without horizontal overflow
  const chatPage = await context.newPage();
  await chatPage.setViewportSize({ width: 320, height: 640 });
  await chatPage.goto("https://chatgpt.com/c/narrow");
  const dock = chatPage.locator(".pp-unified-dock");
  await expect(dock).toBeVisible();
  await expect(dock).toHaveClass(/pp-dock-tight/);
  const dockBox = (await dock.boundingBox())!;
  expect(dockBox.width).toBeLessThanOrEqual(320);

  // 2. Sidepanel at 320px width & 200% zoom (CSS zoom: 2 on 640px viewport) + prefers-reduced-motion
  const panel = await context.newPage();
  await panel.emulateMedia({ reducedMotion: "reduce" });
  await panel.setViewportSize({ width: 320, height: 640 });
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  await expect(panel.locator("#input")).toBeVisible();
  await expect(panel.locator("#enhance-btn")).toBeVisible();
  const hasHorizontalOverflow = await panel.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(hasHorizontalOverflow).toBe(false);

  // Verify reduced-motion CSS applies
  const animDuration = await panel.locator("#enhance-btn").evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(parseFloat(animDuration)).toBeLessThanOrEqual(0.02);

  // Verify 200% zoom keeps #enhance-btn reachable and clickable
  await panel.setViewportSize({ width: 640, height: 800 });
  await panel.evaluate(() => { (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = "2"; });
  await expect(panel.locator("#enhance-btn")).toBeVisible();

  // 3. Keyboard/focus navigation in popup.html
  const popup = await context.newPage();
  await popup.emulateMedia({ reducedMotion: "reduce" });
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.locator("#input").focus();
  await expect(popup.locator("#input")).toBeFocused();
  await popup.keyboard.press("Tab");
  const activeTag = await popup.evaluate(() => document.activeElement?.tagName || "");
  expect(["BUTTON", "TEXTAREA", "SELECT", "A"]).toContain(activeTag);

  await popup.close();
  await panel.close();
  await chatPage.close();
});

const ADAPTER_FIXTURES = [
  {
    name: "chatgpt",
    url: "https://chatgpt.com/c/adapter-check",
    html: `<html><body><main><div data-message-author-role="user">Hi</div><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'"><textarea id="prompt-textarea"></textarea></form></main></body></html>`,
    inputSelector: "#prompt-textarea",
    isTextarea: true,
  },
  {
    name: "claude",
    url: "https://claude.ai/new",
    html: `<html><body><main><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'"><div class="ProseMirror" contenteditable="true" role="textbox" style="min-height:40px"></div></form></main></body></html>`,
    inputSelector: "div[contenteditable='true'].ProseMirror",
    isTextarea: false,
  },
  {
    name: "gemini",
    url: "https://gemini.google.com/app",
    html: `<html><body><main><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'"><rich-textarea><div class="ql-editor" contenteditable="true" style="min-height:40px"></div></rich-textarea></form></main></body></html>`,
    inputSelector: "rich-textarea .ql-editor",
    isTextarea: false,
  },
  {
    name: "deepseek",
    url: "https://chat.deepseek.com/",
    html: `<html><body><main><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'"><textarea id="chat-input"></textarea></form></main></body></html>`,
    inputSelector: "textarea#chat-input",
    isTextarea: true,
  },
  {
    name: "grok",
    url: "https://grok.com/",
    html: `<html><body><main><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'"><textarea placeholder="Ask Grok anything"></textarea></form></main></body></html>`,
    inputSelector: "textarea[placeholder*='Ask Grok']",
    isTextarea: true,
  },
  {
    name: "perplexity",
    url: "https://www.perplexity.ai/",
    html: `<html><body><main><form onsubmit="event.preventDefault();document.body.dataset.submitted='yes'"><textarea placeholder="Ask anything..."></textarea></form></main></body></html>`,
    inputSelector: "textarea[placeholder*='Ask anything']",
    isTextarea: true,
  },
];

for (const fixture of ADAPTER_FIXTURES) {
  test(`mounts dock and inserts into ${fixture.name} without submitting`, async () => {
    const originPattern = new URL(fixture.url).origin + "/**";
    await context.route(originPattern, (route) =>
      route.fulfill({ contentType: "text/html", body: fixture.html })
    );
    const page = await context.newPage();
    await page.goto(fixture.url);
    await expect(page.locator(".pp-unified-dock")).toBeVisible();
    await expect(page.locator("#pp-dock-runway")).toBeVisible();

    const tabId = await worker.evaluate(
      `chrome.tabs.query({}).then(tabs => tabs.find(t => t.url.startsWith('${new URL(fixture.url).origin}')).id)`
    );
    const res = (await worker.evaluate(
      `chrome.tabs.sendMessage(${tabId}, {action:'injectEnhanced', enhanced:'Verified ${fixture.name} prompt'})`
    )) as { success: boolean };
    expect(res.success).toBe(true);

    const dialog = page.getByRole("dialog", { name: "Review enhancement" });
    await expect(dialog).toBeVisible();
    await dialog.locator("#pp-preview-accept").click();

    const input = page.locator(fixture.inputSelector);
    if (fixture.isTextarea) {
      await expect(input).toHaveValue(`Verified ${fixture.name} prompt`);
    } else {
      await expect(input).toHaveText(`Verified ${fixture.name} prompt`);
    }
    await expect(page.locator("body")).not.toHaveAttribute("data-submitted", "yes");
    await page.close();
  });
}
