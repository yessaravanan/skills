import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { loadConfig } from "../lib/config.js";
import { listen } from "../server.js";

async function withServer(overrides, fn) {
  const config = await loadConfig({ demo: true, bind: "127.0.0.1" });
  Object.assign(config, overrides);
  config.port = 0;
  const server = await listen(config);
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`, config);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("demo session and stats are labelled sample data", async () => {
  await withServer({}, async (base) => {
    const session = await fetch(`${base}/api/session`, { headers: { Host: "127.0.0.1" } });
    assert.equal(session.status, 200);
    const body = await session.json();
    assert.equal(body.demo, true);
    const stats = await fetch(`${base}/api/stats`, { headers: { Host: "127.0.0.1" } });
    const payload = await stats.json();
    assert.equal(payload.demo, true);
    assert.ok(payload.disk.some((disk) => disk.name === "External SSD"));
    assert.equal(payload.cpu.ncpu, 18);
    assert.equal(payload.mem.total_gb, 64);
  });
});

test("models always include an architecture label", async () => {
  await withServer({}, async (base) => {
    const response = await fetch(`${base}/api/models`, { headers: { Host: "127.0.0.1" } });
    const { models } = await response.json();
    assert.ok(models.length >= 3);
    for (const model of models) {
      assert.match(model.architectureLabel, /^(MoE|Dense|Unknown)$/);
    }
    assert.equal(models.find((model) => model.id === "gpt-oss-20b")?.family, "gpt-oss");
    assert.equal(models.find((model) => model.id === "gemma-4-26b-a4b")?.family, "gemma");
  });
});

test("mutations without CSRF or Origin fail", async () => {
  await withServer({}, async (base) => {
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { Host: "127.0.0.1", "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "lmstudio", model: "gpt-oss-20b", messages: [{ role: "user", content: "hi" }] }),
    });
    assert.equal(response.status, 403);
  });
});

test("live mode requires an allowlisted Tailscale login", async () => {
  await withServer({
    demo: false,
    auth: { requireTailscaleLogin: true, allowedLogins: ["owner@tailnet.example"] },
  }, async (base) => {
    const denied = await fetch(`${base}/api/stats`, { headers: { Host: "127.0.0.1" } });
    assert.equal(denied.status, 403);
    const deniedBody = await denied.json();
    assert.match(deniedBody.error, /allowHostDevice/);
    const allowed = await fetch(`${base}/api/stats`, {
      headers: { Host: "127.0.0.1", "Tailscale-User-Login": "owner@tailnet.example" },
    });
    assert.equal(allowed.status, 200);
  });
});

test("foreign Host is rejected", async () => {
  await withServer({}, async (base) => {
    const { port } = new URL(base);
    const status = await new Promise((resolve, reject) => {
      const req = http.get({ hostname: "127.0.0.1", port, path: "/api/stats", headers: { Host: "evil.example" } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on("error", reject);
    });
    assert.equal(status, 400);
  });
});

test("Hermes is never given an Open URL", async () => {
  await withServer({}, async (base) => {
    const response = await fetch(`${base}/api/services`, { headers: { Host: "127.0.0.1" } });
    const { services } = await response.json();
    const hermes = services.find((item) => item.id === "hermes");
    assert.equal(hermes.openUrl, null);
    assert.equal(hermes.localOnly, true);
  });
});

test("disabled actions cannot run", async () => {
  await withServer({}, async (base) => {
    const session = await fetch(`${base}/api/session`, { headers: { Host: "127.0.0.1" } });
    const cookie = session.headers.get("set-cookie").split(";")[0];
    const { csrf } = await session.json();
    const response = await fetch(`${base}/api/actions`, {
      method: "POST",
      headers: {
        Host: "127.0.0.1",
        Origin: base,
        Cookie: cookie,
        "X-CSRF-Token": csrf,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ actionId: "restart:lmstudio-agent", confirm: true }),
    });
    assert.equal(response.status, 403);
  });
});
