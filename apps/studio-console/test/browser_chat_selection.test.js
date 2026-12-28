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

    await page.goto(`http://127.0.0.1:${port}/?view=models&theme=light`);
    await page.waitForSelector("#model-grid .tile");
    const modelNames = await page.$$eval("#model-grid h3", (nodes) => nodes.map((node) => node.textContent));
    assert.ok(modelNames.includes("text-embedding-nomic-embed-text-v1.5"));
    await page.goto(`http://127.0.0.1:${port}/?view=chat&theme=light`);
    await page.selectOption("#chat-provider", "lmstudio");
    await page.waitForFunction(() => document.querySelector("#chat-model")?.options.length);
    const chatIds = await page.$$eval("#chat-model option", (options) => options.map((option) => option.value));
    assert.equal(chatIds.includes("text-embedding-nomic-embed-text-v1.5"), false);
    assert.ok(chatIds.includes("gpt-oss-20b"));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`http://127.0.0.1:${port}/?view=health&theme=light`);
    await page.$eval("#demo-banner", (banner) => {
      banner.hidden = true;
    });
    const header = await page.$eval(".top", (top) => {
      const toggle = top.querySelector("#theme-toggle").getBoundingClientRect();
      const box = top.getBoundingClientRect();
      return { rightGap: box.right - toggle.right, toggleRight: toggle.right, headerRight: box.right };
    });
    assert.ok(header.rightGap < 24, `theme toggle should sit at the right end, gap ${header.rightGap}`);

    for (const width of [390, 430]) {
      const phone = await browser.newPage({
        viewport: { width, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      });
      await phone.goto(`http://127.0.0.1:${port}/?view=chat&theme=light`);
      await phone.waitForSelector("#chat-provider");
      const provider = await phone.$eval("#chat-provider", (select) => {
        const style = getComputedStyle(select);
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        ctx.font = style.font;
        const textWidth = ctx.measureText(select.selectedOptions[0]?.textContent || "").width;
        const available = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 18;
        return { label: select.selectedOptions[0]?.textContent || "", textWidth, available, width: select.clientWidth };
      });
      assert.equal(provider.label, "LM Studio");
      assert.ok(provider.textWidth <= provider.available, `provider label clipped at ${width}px: ${JSON.stringify(provider)}`);
      await phone.close();
    }
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
