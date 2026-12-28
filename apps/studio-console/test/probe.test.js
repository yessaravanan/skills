import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { fetchJson, normalizeProbeHost, probeFetch } from "../lib/http.js";
import { probeServices } from "../lib/inventory.js";
import { loadConfig } from "../lib/config.js";

function listen(handler) {
  const server = http.createServer(handler);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

test("probes treat a redirect as up without following it", async () => {
  const server = await listen((req, res) => {
    res.writeHead(307, { Location: "http://127.0.0.1:9/elsewhere" });
    res.end();
  });
  const { port } = server.address();
  try {
    const result = await fetchJson(`http://127.0.0.1:${port}/`, { allowRedirect: true });
    assert.equal(result.status, 307);
    const services = await probeServices({
      demo: false,
      services: [{ id: "omniroute", name: "OmniRoute", probeUrl: `http://127.0.0.1:${port}/`, openUrl: null }],
    });
    assert.equal(services[0].status, "up");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("probes treat 401 and 403 as up", async () => {
  for (const status of [401, 403]) {
    const server = await listen((req, res) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "auth required" }));
    });
    const { port } = server.address();
    try {
      const services = await probeServices({
        demo: false,
        services: [{ id: "omniroute", name: "OmniRoute", probeUrl: `http://127.0.0.1:${port}/v1/models`, openUrl: null }],
      });
      assert.equal(services[0].status, "up");
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }
});

test("probes still treat 404 as down", async () => {
  const server = await listen((req, res) => {
    res.writeHead(404);
    res.end();
  });
  const { port } = server.address();
  try {
    const services = await probeServices({
      demo: false,
      services: [{ id: "switchboard", name: "Switchboard", probeUrl: `http://127.0.0.1:${port}/health`, openUrl: null }],
    });
    assert.equal(services[0].status, "down");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("probeHost is sent on the probe and 403 counts as up", async () => {
  const server = await listen((req, res) => {
    if (req.headers.host === "studio.example.ts.net:8788") {
      res.writeHead(403);
      res.end();
      return;
    }
    res.writeHead(421);
    res.end();
  });
  const { port } = server.address();
  try {
    const bare = await probeFetch(`http://127.0.0.1:${port}/`);
    assert.equal(bare.status, 421);
    const withoutHost = await probeServices({
      demo: false,
      services: [{ id: "homebase", name: "Homebase", probeUrl: `http://127.0.0.1:${port}/`, openUrl: null }],
    });
    assert.equal(withoutHost[0].status, "down");
    const hosted = await probeServices({
      demo: false,
      services: [{
        id: "homebase",
        name: "Homebase",
        probeUrl: `http://127.0.0.1:${port}/`,
        probeHost: "studio.example.ts.net:8788",
        openUrl: null,
      }],
    });
    assert.equal(hosted[0].status, "up");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("probeHost rejects CR and LF", () => {
  assert.throws(() => normalizeProbeHost("studio.example.ts.net\r\nX-Injected: yes"), /CR or LF/);
  assert.equal(normalizeProbeHost("studio.example.ts.net:8788"), "studio.example.ts.net:8788");
});

test("example config accepts the placeholder probeHost", async () => {
  const config = await loadConfig({ demo: true });
  const homebase = config.services.find((service) => service.id === "homebase");
  assert.equal(homebase?.probeHost, "studio.example.ts.net:8788");
});

test("non-probe fetches still refuse redirects", async () => {
  const server = await listen((req, res) => {
    res.writeHead(302, { Location: "http://127.0.0.1:9/elsewhere" });
    res.end();
  });
  const { port } = server.address();
  try {
    await assert.rejects(() => fetchJson(`http://127.0.0.1:${port}/`), /redirect/i);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
