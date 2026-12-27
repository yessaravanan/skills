import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { fetchJson } from "../lib/http.js";
import { probeServices } from "../lib/inventory.js";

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
