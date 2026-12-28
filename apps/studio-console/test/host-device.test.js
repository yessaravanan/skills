import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { loadConfig } from "../lib/config.js";
import { listen } from "../server.js";
import { hostDeviceAllowed, lastForwardedFor, loginAllowed } from "../lib/security.js";

const HOST_IP = "100.64.0.10";
const OTHER_IP = "100.64.0.20";
const TS_HOST = "studio.example.ts.net";

function request(port, headers) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: "127.0.0.1", port, path: "/api/stats", headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        resolve({
          status: res.statusCode,
          body: Buffer.concat(chunks).toString("utf8"),
          type: res.headers["content-type"] || "",
        });
      });
    });
    req.on("error", reject);
  });
}

function pageRequest(port, headers) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: "127.0.0.1", port, path: "/", headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        resolve({
          status: res.statusCode,
          body: Buffer.concat(chunks).toString("utf8"),
          type: res.headers["content-type"] || "",
        });
      });
    });
    req.on("error", reject);
  });
}

async function withLiveServer(auth, fn) {
  const config = await loadConfig({ demo: true, bind: "127.0.0.1" });
  config.demo = false;
  config.auth = {
    requireTailscaleLogin: true,
    allowedLogins: ["owner@tailnet.example"],
    allowHostDevice: [],
    ...auth,
  };
  config.port = 0;
  const server = await listen(config);
  const { port } = server.address();
  try {
    await fn(port, config);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("last X-Forwarded-For address is the one tailscale serve appended", () => {
  const req = { headers: { "x-forwarded-for": `${OTHER_IP}, ${HOST_IP}` } };
  assert.equal(lastForwardedFor(req), HOST_IP);
});

test("host device access stays off until allowHostDevice lists the Studio IPs", async () => {
  await withLiveServer({}, async (port) => {
    const denied = await request(port, {
      Host: TS_HOST,
      "X-Forwarded-For": HOST_IP,
    });
    assert.equal(denied.status, 403);
    assert.match(denied.body, /allowHostDevice/);
  });
});

test("host device is allowed only for the Studio IP and configured .ts.net host", async () => {
  await withLiveServer({ allowHostDevice: [HOST_IP] }, async (port, config) => {
    const allowed = await request(port, {
      Host: `${TS_HOST}:8445`,
      "X-Forwarded-For": `${OTHER_IP}, ${HOST_IP}`,
    });
    assert.equal(allowed.status, 200);

    const otherDevice = await request(port, {
      Host: TS_HOST,
      "X-Forwarded-For": OTHER_IP,
    });
    assert.equal(otherDevice.status, 403);

    const spoofedLastHop = await request(port, {
      Host: TS_HOST,
      "X-Forwarded-For": `${HOST_IP}, ${OTHER_IP}`,
    });
    assert.equal(spoofedLastHop.status, 403);

    const wrongHost = await request(port, {
      Host: "127.0.0.1",
      "X-Forwarded-For": HOST_IP,
    });
    assert.equal(wrongHost.status, 403);

    const withLogin = await request(port, {
      Host: TS_HOST,
      "Tailscale-User-Login": "owner@tailnet.example",
    });
    assert.equal(withLogin.status, 200);

    const foreignLogin = await request(port, {
      Host: TS_HOST,
      "Tailscale-User-Login": "other@tailnet.example",
      "X-Forwarded-For": HOST_IP,
    });
    assert.equal(foreignLogin.status, 403);

    assert.equal(loginAllowed({
      headers: { host: TS_HOST, "x-forwarded-for": HOST_IP },
    }, config), true);
    assert.equal(hostDeviceAllowed({
      headers: { host: TS_HOST, "x-forwarded-for": OTHER_IP },
    }, config), false);
  });
});

test("missing login page explains the Studio host-device setting", async () => {
  await withLiveServer({}, async (port) => {
    const denied = await pageRequest(port, {
      Host: TS_HOST,
      Accept: "text/html",
    });
    assert.equal(denied.status, 403);
    assert.match(denied.type, /text\/html/);
    assert.match(denied.body, /auth\.allowHostDevice/);
    assert.match(denied.body, /Studio itself/);
  });
});
