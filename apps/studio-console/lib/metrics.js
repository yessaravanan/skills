import os from "node:os";
import { runCommand } from "./exec.js";
import { fetchJson } from "./http.js";
import { demoHistory, demoStats } from "./demo.js";
import { coreBusyDelta, memoryUsedBytes, parseDf, parseNetstat, parseVmStat, pickDisks, pressureLabel } from "./parse.js";
import { normalizeHistoryRow, normalizeStats } from "./units.js";

const history = [];
const HISTORY_LIMIT = 180;
const VIEW_WINDOW_MS = 15000;
let lastNet = null;
let lastCores = null;
let cache = null;
let inflight = null;
let lastViewer = 0;
let timer = null;

function pushHistory(stats) {
  history.push(normalizeHistoryRow({
    ts: stats.ts,
    iso: stats.iso,
    cpu: stats.cpu?.busy ?? null,
    gpu: stats.gpu?.util ?? null,
    mem_pct: stats.mem?.used_pct ?? null,
    mem_used_gb: stats.mem?.used_gb ?? null,
    pressure: stats.mem?.pressure ?? null,
    swap_mb: stats.mem?.swap?.used_mb ?? null,
    net_in: stats.net?.in_bps ?? null,
    net_out: stats.net?.out_bps ?? null,
    disk_free_gb: stats.disk?.[0]?.free_gb ?? null,
    thermal: stats.thermal?.state ?? null,
    load1: stats.cpu?.load?.[0] ?? null,
    lm_loaded: stats.lmstudio?.loaded ?? null,
  }));
  if (history.length > HISTORY_LIMIT) history.shift();
}

function snapshotCores() {
  return os.cpus().map((cpu) => {
    const times = cpu.times;
    return {
      idle: times.idle,
      total: times.user + times.nice + times.sys + times.idle + times.irq,
    };
  });
}

function cpuBusy() {
  const current = snapshotCores();
  const cores = coreBusyDelta(lastCores, current).map((value) => Math.round(value * 10) / 10);
  lastCores = current;
  const busy = cores.length ? cores.reduce((sum, value) => sum + value, 0) / cores.length : 0;
  return { busy: Math.round(busy * 10) / 10, cores };
}

async function macMemory() {
  const total = os.totalmem();
  let used = 0;
  let wired = 0;
  let compressed = 0;
  let cached = 0;
  let app = 0;
  try {
    const vm = await runCommand("/usr/bin/vm_stat", []);
    const parsed = parseVmStat(vm.stdout);
    used = memoryUsedBytes(parsed);
    app = Math.max(0, parsed.anonymous - parsed.purgeable) * parsed.pageSize;
    wired = parsed.wired * parsed.pageSize;
    compressed = parsed.compressed * parsed.pageSize;
    cached = parsed.fileBacked * parsed.pageSize;
  } catch {
    used = Math.max(0, total - os.freemem());
  }
  let swap = { total_mb: 0, used_mb: 0, free_mb: 0 };
  try {
    const swapOut = await runCommand("/usr/sbin/sysctl", ["-n", "vm.swapusage"]);
    const match = /total = ([\d.]+)M\s+used = ([\d.]+)M\s+free = ([\d.]+)M/.exec(swapOut.stdout);
    if (match) swap = { total_mb: Number(match[1]), used_mb: Number(match[2]), free_mb: Number(match[3]) };
  } catch {
    // Swap is optional.
  }
  let pressure = "unknown";
  try {
    const level = await runCommand("/usr/sbin/sysctl", ["-n", "kern.memorystatus_vm_pressure_level"]);
    pressure = pressureLabel(level.stdout.trim());
  } catch {
    pressure = "unknown";
  }
  const gb = (bytes) => bytes / 1024 / 1024 / 1024;
  return {
    total_gb: gb(total),
    used_gb: gb(used),
    free_gb: gb(Math.max(0, total - used)),
    used_pct: total ? (used / total) * 100 : 0,
    app_gb: gb(app),
    wired_gb: gb(wired),
    compressed_gb: gb(compressed),
    cached_gb: gb(cached),
    pressure,
    swap,
  };
}

async function macDisks() {
  try {
    const df = await runCommand("/bin/df", ["-kP"]);
    return pickDisks(parseDf(df.stdout));
  } catch {
    return [];
  }
}

async function macNetwork() {
  try {
    const out = await runCommand("/usr/sbin/netstat", ["-ibn"]);
    const { inBytes, outBytes } = parseNetstat(out.stdout);
    const now = Date.now();
    let inBps = 0;
    let outBps = 0;
    if (lastNet) {
      const dt = Math.max(0.001, (now - lastNet.ts) / 1000);
      inBps = Math.max(0, (inBytes - lastNet.inBytes) / dt);
      outBps = Math.max(0, (outBytes - lastNet.outBytes) / dt);
    }
    lastNet = { ts: now, inBytes, outBytes };
    return { in_bps: inBps, out_bps: outBps };
  } catch {
    return { in_bps: 0, out_bps: 0 };
  }
}

async function macGpu() {
  try {
    const out = await runCommand("/usr/sbin/ioreg", ["-r", "-d", "1", "-c", "IOAccelerator"]);
    const util = /"Device Utilization %"\s*=\s*(\d+)/.exec(out.stdout);
    const used = /"In use system memory"\s*=\s*(\d+)/.exec(out.stdout);
    const alloc = /"Alloc system memory"\s*=\s*(\d+)/.exec(out.stdout);
    return {
      util: util ? Number(util[1]) : null,
      in_use_mb: used ? Number(used[1]) / 1024 / 1024 : null,
      alloc_mb: alloc ? Number(alloc[1]) / 1024 / 1024 : null,
    };
  } catch {
    return { util: null, in_use_mb: null, alloc_mb: null };
  }
}

async function macThermal() {
  try {
    const out = await runCommand("/usr/bin/pmset", ["-g", "therm"]);
    const text = `${out.stdout}\n${out.stderr}`;
    if (/CPU_Speed_Limit\s*=\s*(\d+)/.test(text)) {
      const limit = Number(/CPU_Speed_Limit\s*=\s*(\d+)/.exec(text)[1]);
      if (limit < 100) return { state: "throttled", detail: `CPU speed limit ${limit}%` };
    }
    if (/No thermal warning/i.test(text) || /thermal level:\s*0/i.test(text)) {
      return { state: "nominal", detail: "No thermal warning recorded" };
    }
    return { state: "unknown", detail: text.trim().slice(0, 160) || "Thermal state unavailable" };
  } catch {
    return { state: "unknown", detail: "Thermal collector unavailable" };
  }
}

async function macProcs() {
  try {
    const out = await runCommand("/bin/ps", ["-Ao", "pcpu,pmem,comm"]);
    const rows = out.stdout
      .trim()
      .split("\n")
      .slice(1)
      .map((line) => {
        const match = line.trim().match(/^([\d.]+)\s+([\d.]+)\s+(.*)$/);
        if (!match) return null;
        return {
          name: match[3].split("/").pop(),
          cpu: Number(match[1]),
          mem_mb: (Number(match[2]) * os.totalmem()) / 100 / 1024 / 1024,
        };
      })
      .filter(Boolean);
    return {
      by_cpu: [...rows].sort((a, b) => b.cpu - a.cpu).slice(0, 6),
      by_mem: [...rows].sort((a, b) => b.mem_mb - a.mem_mb).slice(0, 6),
    };
  } catch {
    return { by_cpu: [], by_mem: [] };
  }
}

async function collectLocal() {
  const now = Date.now();
  const cpu = cpuBusy();
  const stats = {
    ts: now,
    iso: new Date(now).toISOString(),
    uptime_s: os.uptime(),
    demo: false,
    cpu: { busy: cpu.busy, cores: cpu.cores, load: os.loadavg(), ncpu: os.cpus().length },
    gpu: { util: null, in_use_mb: null, alloc_mb: null },
    mem: {
      total_gb: os.totalmem() / 1024 / 1024 / 1024,
      used_gb: (os.totalmem() - os.freemem()) / 1024 / 1024 / 1024,
      free_gb: os.freemem() / 1024 / 1024 / 1024,
      used_pct: ((os.totalmem() - os.freemem()) / os.totalmem()) * 100,
      app_gb: null,
      wired_gb: null,
      compressed_gb: null,
      cached_gb: null,
      pressure: "unknown",
      swap: { total_mb: 0, used_mb: 0, free_mb: 0 },
    },
    net: { in_bps: 0, out_bps: 0 },
    procs: { by_cpu: [], by_mem: [] },
    disk: [],
    thermal: { state: "unknown", detail: "Collector not available on this OS" },
    lmstudio: { app_running: false, loaded: 0, models: 0, details: [], size_gb: 0 },
  };

  if (process.platform === "darwin") {
    stats.mem = await macMemory();
    stats.disk = await macDisks();
    stats.net = await macNetwork();
    stats.gpu = await macGpu();
    stats.thermal = await macThermal();
    stats.procs = await macProcs();
  }
  return stats;
}

export function normalizeThermal(thermal) {
  if (thermal == null || thermal === "") return { state: "unknown", detail: "Thermal state unavailable" };
  let source = thermal;
  if (typeof source === "string") {
    const text = source.trim();
    if (text.startsWith("{")) {
      try {
        source = JSON.parse(text);
      } catch {
        source = { state: "unknown", detail: text };
      }
    } else {
      source = { state: "unknown", detail: text };
    }
  }
  let state = String(source.state || "unknown");
  let detail = source.detail == null ? "" : String(source.detail);
  if (detail.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(detail);
      if (parsed && typeof parsed === "object") {
        state = String(parsed.state || state);
        detail = parsed.detail == null ? detail : String(parsed.detail);
      }
    } catch {
      // Keep the original detail text.
    }
  }
  const notes = detail
    .split(/Note:\s*/i)
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const warnings = notes.filter((item) => !/^no .+\brecorded\.?$/i.test(item));
  const cleanState = state.trim() || "unknown";
  if (!warnings.length) {
    return { state: cleanState, detail: "No thermal warning recorded" };
  }
  return { state: cleanState, detail: warnings.join(" · ") };
}

async function collectFresh(config) {
  if (config.demo) return demoStats();
  if (config.studioMonitor?.enabled) {
    try {
      const result = await fetchJson(`${config.studioMonitor.baseUrl.replace(/\/$/, "")}/api/stats`);
      if (result.ok && result.body) {
        return { ...result.body, thermal: normalizeThermal(result.body.thermal), demo: false, source: "studio-monitor" };
      }
    } catch {
      // Fall through to local collectors.
    }
  }
  return collectLocal();
}

export function noteViewer() {
  lastViewer = Date.now();
}

export function cachedStats() {
  return cache;
}

export function viewerIdleMs() {
  return lastViewer ? Date.now() - lastViewer : Number.POSITIVE_INFINITY;
}

export async function collectStats(config, { viewer = false } = {}) {
  if (viewer) noteViewer();
  if (cache && Date.now() - cache.ts < 1500) return cache;
  if (inflight) return inflight;
  inflight = collectFresh(config)
    .then((raw) => {
      const stats = normalizeStats(raw);
      stats.thermal = normalizeThermal(stats.thermal);
      cache = stats;
      pushHistory(stats);
      return stats;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export async function collectHistory(config, { viewer = false } = {}) {
  if (viewer) noteViewer();
  if (config.demo) return demoHistory().map(normalizeHistoryRow);
  if (config.studioMonitor?.enabled) {
    try {
      const result = await fetchJson(`${config.studioMonitor.baseUrl.replace(/\/$/, "")}/api/history`);
      if (result.ok && Array.isArray(result.body)) return result.body.map(normalizeHistoryRow);
    } catch {
      // Use the in-memory ring.
    }
  }
  return history.slice();
}

export function startSampler(config) {
  if (timer) return timer;
  timer = setInterval(() => {
    if (Date.now() - lastViewer > VIEW_WINDOW_MS) return;
    collectStats(config).catch(() => {});
  }, 2000);
  return timer;
}

export function stopSampler() {
  if (timer) clearInterval(timer);
  timer = null;
}
