import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertSafeBind, assertSafeOpenUrl, assertSafeUpstream, isLoopback, isTailscaleAddress } from "./bind.js";
import { normalizeProbeHost } from "./http.js";
import { DEFAULT_ARCH_MAP } from "./models.js";

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLACEHOLDER_LOGIN = /^(user@example\.com|owner@example\.com)$/i;

function merge(base, overlay) {
  if (!overlay || typeof overlay !== "object" || Array.isArray(overlay)) return overlay ?? base;
  const out = { ...base };
  for (const [key, value] of Object.entries(overlay)) {
    if (value && typeof value === "object" && !Array.isArray(value) && typeof base?.[key] === "object") {
      out[key] = merge(base[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function validateUrls(config) {
  const upstreams = [];
  if (config.studioMonitor?.baseUrl) upstreams.push(config.studioMonitor.baseUrl);
  if (config.lmStudio?.baseUrl) upstreams.push(config.lmStudio.baseUrl);
  if (config.omniroute?.baseUrl) upstreams.push(config.omniroute.baseUrl);
  for (const server of config.openaiServers || []) upstreams.push(server.baseUrl);
  for (const service of config.services || []) {
    if (service.probeUrl) upstreams.push(service.probeUrl);
    if (service.openUrl) assertSafeOpenUrl(service.openUrl);
    if (service.probeHost != null && service.probeHost !== "") service.probeHost = normalizeProbeHost(service.probeHost);
  }
  for (const url of upstreams) assertSafeUpstream(url);
}

function validateHostDevice(config) {
  const value = config.auth?.allowHostDevice;
  if (value == null || value === false) {
    config.auth = { ...(config.auth || {}), allowHostDevice: [] };
    return;
  }
  if (!Array.isArray(value)) {
    throw new Error("auth.allowHostDevice must be an array of the Studio's Tailscale IPs");
  }
  for (const item of value) {
    const ip = String(item || "").trim();
    if (!ip) continue;
    if (!isTailscaleAddress(ip)) {
      throw new Error("auth.allowHostDevice may list only Tailscale addresses");
    }
  }
}

function realLogins(config) {
  return (config.auth?.allowedLogins || [])
    .map((item) => String(item).trim())
    .filter((item) => item && !PLACEHOLDER_LOGIN.test(item));
}

export function assertLiveReady(config) {
  if (config.demo) {
    if (!isLoopback(config.bind)) throw new Error("Demo mode may bind only to loopback");
    return;
  }
  if (!isLoopback(config.bind)) {
    throw new Error("Live mode must bind to loopback so Tailscale identity headers can be trusted");
  }
  config.auth = { ...(config.auth || {}), requireTailscaleLogin: true };
  if (!realLogins(config).length) {
    throw new Error("Live mode needs a real allowlisted Tailscale login in config.local.json");
  }
}

export async function loadConfig(options = {}) {
  const examplePath = path.join(APP_ROOT, "config.example.json");
  const localPath = path.join(APP_ROOT, "config.local.json");
  const example = JSON.parse(await readFile(examplePath, "utf8"));
  let local = {};
  try {
    local = JSON.parse(await readFile(localPath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const config = merge(example, local);
  config.modelArchMap = { ...DEFAULT_ARCH_MAP, ...(config.modelArchMap || {}) };
  if (options.demo) config.demo = true;
  if (options.port) config.port = Number(options.port);
  if (options.bind) config.bind = options.bind;
  config.bind = assertSafeBind(config.bind);
  config.port = Number(config.port) || 8792;
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error("Port must be an integer from 1 to 65535");
  }
  validateUrls(config);
  validateHostDevice(config);
  if (!options.skipLiveCheck) assertLiveReady(config);
  config.appRoot = APP_ROOT;
  return config;
}

export function parseArgs(argv) {
  const options = { demo: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--demo") options.demo = true;
    else if (token === "--port") options.port = argv[++i];
    else if (token === "--bind") options.bind = argv[++i];
    else if (token === "--help") options.help = true;
    else throw new Error(`Unknown argument: ${token}`);
  }
  return options;
}
