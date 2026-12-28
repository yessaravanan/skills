import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { loadConfig, parseArgs } from "./lib/config.js";
import { assertSafeBind } from "./lib/bind.js";
import {
  applySecurityHeaders,
  checkCsrf,
  csrfCookie,
  hostAllowed,
  isMutation,
  loginAllowed,
  loginDeniedMessage,
  loginDeniedPage,
  newCsrfToken,
  originAllowed,
  readCsrfCookie,
  viewerIsLoopback,
} from "./lib/security.js";
import { collectHistory, collectStats, noteViewer, startSampler } from "./lib/metrics.js";
import { listModels, probeServices } from "./lib/inventory.js";
import { listActions, readAudit, runAction } from "./lib/actions.js";
import { chatProviders, streamChat } from "./lib/chat.js";
import { logLine } from "./lib/log.js";
import { fileURLToPath } from "node:url";

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
};

function send(res, status, body, headers = {}) {
  const payload = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": typeof body === "string" || Buffer.isBuffer(body) ? headers["Content-Type"] || "text/plain; charset=utf-8" : "application/json; charset=utf-8",
    ...headers,
  });
  res.end(payload);
}

async function readBody(req, limit = 200_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const error = new Error("Request too large");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function serveStatic(req, res) {
  const url = new URL(req.url, "http://127.0.0.1");
  let rel = decodeURIComponent(url.pathname);
  if (rel === "/") rel = "/index.html";
  const dest = path.normalize(path.join(PUBLIC, rel));
  if (!dest.startsWith(PUBLIC + path.sep) && dest !== PUBLIC) {
    send(res, 403, { error: "Forbidden" });
    return;
  }
  try {
    const info = await stat(dest);
    if (!info.isFile()) {
      send(res, 404, { error: "Not found" });
      return;
    }
    const data = await readFile(dest);
    send(res, 200, data, { "Content-Type": MIME[path.extname(dest)] || "application/octet-stream" });
  } catch {
    send(res, 404, { error: "Not found" });
  }
}

export function createServer(config) {
  return http.createServer(async (req, res) => {
    applySecurityHeaders(res);
    try {
      if (!hostAllowed(req, config)) {
        send(res, 400, { error: "Host not allowed" });
        return;
      }
      if (!loginAllowed(req, config)) {
        const accept = String(req.headers.accept || "");
        const wantsHtml = accept.includes("text/html") || !String(req.url || "").startsWith("/api/");
        if (wantsHtml) {
          send(res, 403, loginDeniedPage(), { "Content-Type": "text/html; charset=utf-8" });
        } else {
          send(res, 403, { error: loginDeniedMessage() });
        }
        return;
      }

      const url = new URL(req.url, "http://127.0.0.1");
      if (isMutation(req.method)) {
        if (!originAllowed(req, config) || !checkCsrf(req)) {
          send(res, 403, { error: "CSRF or Origin check failed" });
          return;
        }
      }

      if (req.method === "GET" && url.pathname === "/api/session") {
        const token = readCsrfCookie(req) || newCsrfToken();
        send(res, 200, {
          demo: Boolean(config.demo),
          csrf: token,
          actionsEnabled: Boolean(config.actions?.enabled),
          providers: chatProviders(config),
        }, { "Set-Cookie": csrfCookie(token) });
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/stats") {
        send(res, 200, await collectStats(config, { viewer: true }));
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/history") {
        send(res, 200, await collectHistory(config, { viewer: true }));
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/models") {
        noteViewer();
        send(res, 200, { models: await listModels(config) });
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/provider-models") {
        const body = await readBody(req);
        if (String(body.provider || "") !== "omniroute") {
          send(res, 400, { error: "Only OmniRoute model listing uses this route" });
          return;
        }
        const key = String(req.headers["x-omniroute-key"] || "");
        if (!key) {
          send(res, 400, { error: "OmniRoute key required in this browser tab" });
          return;
        }
        send(res, 200, { models: await listModels(config, { omnirouteKey: key }) });
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/services") {
        noteViewer();
        send(res, 200, { services: await probeServices(config, { viewerLoopback: viewerIsLoopback(req) }) });
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/actions") {
        send(res, 200, { actions: listActions(config), audit: readAudit() });
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/actions") {
        const body = await readBody(req);
        const models = await listModels(config);
        send(res, 200, await runAction(config, body, models));
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/chat") {
        const body = await readBody(req);
        await streamChat(config, body, req, res);
        return;
      }
      if (req.method === "GET" || req.method === "HEAD") {
        await serveStatic(req, res);
        return;
      }
      send(res, 405, { error: "Method not allowed" });
    } catch (error) {
      const status = error.status || 500;
      if (!res.headersSent) send(res, status, { error: error.message || "Server error" });
      else res.end();
      if (status >= 500) logLine("error", "request failed", { path: req.url, message: error.message });
    }
  });
}

export async function listen(config) {
  const bind = assertSafeBind(config.bind);
  const server = createServer(config);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(config.port, bind, resolve);
  });
  return server;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirect) {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log("Usage: node server.js [--demo] [--port 8792] [--bind 127.0.0.1]");
    process.exit(0);
  }
  const config = await loadConfig(options);
  startSampler(config);
  const server = await listen(config);
  logLine("info", "studio console listening", { bind: config.bind, port: config.port, demo: Boolean(config.demo) });
  const shutdown = () => server.close(() => process.exit(0));
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
