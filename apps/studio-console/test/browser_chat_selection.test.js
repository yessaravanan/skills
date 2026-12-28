import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../lib/config.js";
import { listen } from "../server.js";

test("chat provider and model survive a refresh", async (t) => {
  let chromium;
  try {
    const playwright = await import("/tmp/pw/node_modules/playwright-core/index.js");
    chromium = playwright.chromium || playwright.default?.chromium;
  } catch {
    t.skip("Playwright is not available in this environment");
    return;
  }
  if (!chromium) {
    t.skip("Playwright chromium launcher is not available");
    return;
  }
  const config = await loadConfig({ demo: true, bind: "127.0.0.1" });
  config.port = 0;
  const server = await listen(config);
  const { port } = server.address();
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    args: ["--no-sandbox", "--disable-gpu"],
  });
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/?view=chat&theme=light`);
    await page.waitForSelector("#chat-provider");
    await page.selectOption("#chat-provider", "litert");
    await page.waitForFunction(() => document.querySelector("#chat-model")?.value);
    const closed = await page.$eval("#chat-model", (select) => ({
      selected: select.selectedOptions[0]?.textContent || "",
      badge: document.querySelector("#chat-arch")?.textContent || "",
    }));
    assert.doesNotMatch(closed.selected, / · (MoE|Dense|Unknown)$/);
    assert.match(closed.badge, /^(MoE|Dense|Unknown)$/);
    await page.focus("#chat-model");
    const labels = await page.$$eval("#chat-model option", (options) => options.map((option) => option.textContent));
    assert.ok(labels.length > 0);
    for (const label of labels) assert.match(label, / · (MoE|Dense|Unknown)$/);
    await page.$eval("#chat-model", (select) => select.blur());
    const chosen = await page.inputValue("#chat-model");
    await page.waitForTimeout(4500);
    assert.equal(await page.inputValue("#chat-provider"), "litert");
    assert.equal(await page.inputValue("#chat-model"), chosen);
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
