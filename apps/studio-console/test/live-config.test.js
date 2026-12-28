import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../lib/config.js";

test("live mode refuses the placeholder allowlist", async () => {
  await assert.rejects(() => loadConfig({ demo: false }), /real allowlisted Tailscale login/);
});

test("demo mode stays available on loopback", async () => {
  const config = await loadConfig({ demo: true });
  assert.equal(config.demo, true);
  assert.equal(config.bind, "127.0.0.1");
});
