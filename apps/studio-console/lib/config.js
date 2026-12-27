import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertSafeBind, assertSafeUpstream } from "./bind.js";

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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
  const urls = [];
  if (config.studioMonitor?.baseUrl) urls.push(config.studioMonitor.baseUrl);
  if (config.lmStudio?.baseUrl) urls.push(config.lmStudio.baseUrl);
  if (config.omniroute?.baseUrl) urls.push(config.omniroute.baseUrl);
  for (const server of config.openaiServers || []) urls.push(server.baseUrl);
  for (const service of config.services || []) {
    if (service.probeUrl) urls.push(service.probeUrl);
    if (service.openUrl) urls.push(service.openUrl);
  }
  for (const url of urls) assertSafeUpstream(url);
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
  if (options.demo) config.demo = true;
  if (options.port) config.port = Number(options.port);
  if (options.bind) config.bind = options.bind;
  config.bind = assertSafeBind(config.bind);
  config.port = Number(config.port) || 8792;
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error("Port must be an integer from 1 to 65535");
  }
  validateUrls(config);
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
