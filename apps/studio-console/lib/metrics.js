import os from "node:os";
import { runCommand } from "./exec.js";
import { fetchJson } from "./http.js";
import { demoHistory, demoStats } from "./demo.js";

const history = [];
const HISTORY_LIMIT = 180;
let lastNet = null;
let lastCpu = null;

function pushHistory(stats) {
  history.push({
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
  });
  if (history.length > HISTORY_LIMIT) history.shift();
}

function cpuBusy() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  const cores = [];
  for (const cpu of cpus) {
    const times = cpu.times;
    const sum = times.user + times.nice + times.sys + times.idle + times.irq;
    const busy = sum - times.idle;
    cores.push(sum ? Math.round((busy / sum) * 1000) / 10 : 0);
    idle += times.idle;
    total += sum;
  }
  if (!lastCpu) {
    lastCpu = { idle, total, cores };
    return { busy: cores.reduce((a, b) => a + b, 0) / (cores.length || 1), cores };
  }
  const idleDelta = idle - lastCpu.idle;
  const totalDelta = total - lastCpu.total;
  lastCpu = { idle, total, cores };
  const busy = totalDelta > 0 ? ((totalDelta - idleDelta) / totalDelta) * 100 : 0;
  return { busy: Math.round(busy * 10) / 10, cores };
}

async function macMemory() {
  const total = os.totalmem();
  const pageSize = 16384;
  let used = total - os.freemem();
  let wired = 0;
  let compressed = 0;
  let cached = 0;
  let app = 0;
  try {
    const vm = await runCommand("/usr/bin/vm_stat", []);
    const grab = (label) => {
      const match = new RegExp(`${label}:\\s+(\\d+)`).exec(vm.stdout);
      return match ? Number(match[1]) * pageSize : 0;
    };
    wired = grab("Pages wired down");
    compressed = grab("Pages occupied by compressor");
    cached = grab("File-backed pages") || grab("Pages purgeable");
    app = grab("Anonymous pages");
    const free = grab("Pages free") + grab("Pages speculative");
    used = Math.max(0, total - free);
  } catch {
    // Fall back to Node's process-wide figures.
  }
  let swap = { total_mb: 0, used_mb: 0, free_mb: 0 };
  try {
    const swapOut = await runCommand("/usr/sbin/sysctl", ["vm.swapusage"]);
    const match = /total = ([\d.]+)M\s+used = ([\d.]+)M\s+free = ([\d.]+)M/.exec(swapOut.stdout);
    if (match) {
      swap = { total_mb: Number(match[1]), used_mb: Number(match[2]), free_mb: Number(match[3]) };
    }
  } catch {
    // Swap is optional.
  }
  let pressure = "unknown";
  try {
    const pressureOut = await runCommand("/usr/bin/memory_pressure", []);
    if (/critical/i.test(pressureOut.stdout)) pressure = "critical";
    else if (/warn/i.test(pressureOut.stdout)) pressure = "warn";
    else pressure = "normal";
  } catch {
    const pct = total ? used / total : 0;
    pressure = pct > 0.9 ? "warn" : "normal";
  }
  const gb = (bytes) => Math.round((bytes / 1024 / 1024 / 1024) * 10) / 10;
  return {
    total_gb: gb(total),
    used_gb: gb(used),
    free_gb: gb(Math.max(0, total - used)),
    used_pct: total ? Math.round((used / total) * 1000) / 10 : 0,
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
    const rows = [];
    for (const line of df.stdout.trim().split("\n").slice(1)) {
      const parts = line.split(/\s+/);
      if (parts.length < 6) continue;
      const mount = parts[5];
      if (mount !== "/" && !mount.startsWith("/Volumes/")) continue;
      if (/^\/Volumes\/(Recovery|VM|Update|xarts|iSCPreboot|Hardware|Preboot)/.test(mount)) continue;
      const total = Number(parts[1]) / 1024 / 1024;
      const used = Number(parts[2]) / 1024 / 1024;
      const free = Number(parts[3]) / 1024 / 1024;
      rows.push({
        name: mount === "/" ? "Macintosh HD" : mount.split("/").pop(),
        mount,
        internal: mount === "/",
        total_gb: Math.round(total * 10) / 10,
        free_gb: Math.round(free * 10) / 10,
        used_gb: Math.round(used * 10) / 10,
        used_pct: total ? Math.round((used / total) * 1000) / 10 : 0,
      });
    }
    return rows;
  } catch {
    return [];
  }
}

async function macNetwork() {
  try {
    const out = await runCommand("/usr/sbin/netstat", ["-ib"]);
    let inBytes = 0;
    let outBytes = 0;
    for (const line of out.stdout.split("\n")) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 10) continue;
      if (parts[0] === "Name" || parts[0] === "lo0") continue;
      const ibytes = Number(parts[6]);
      const obytes = Number(parts[9]);
      if (Number.isFinite(ibytes)) inBytes += ibytes;
      if (Number.isFinite(obytes)) outBytes += obytes;
    }
    const now = Date.now();
    let inBps = 0;
    let outBps = 0;
    if (lastNet) {
      const dt = Math.max(0.001, (now - lastNet.ts) / 1000);
      inBps = Math.max(0, Math.round((inBytes - lastNet.inBytes) / dt));
      outBps = Math.max(0, Math.round((outBytes - lastNet.outBytes) / dt));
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
      in_use_mb: used ? Math.round(Number(used[1]) / 1024 / 1024) : null,
      alloc_mb: alloc ? Math.round(Number(alloc[1]) / 1024 / 1024) : null,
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
        return { name: match[3].split("/").pop(), cpu: Number(match[1]), mem_mb: Math.round(Number(match[2]) * os.totalmem() / 100 / 1024 / 1024) };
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
  const load = os.loadavg();
  const stats = {
    ts: now,
    iso: new Date(now).toISOString(),
    uptime_s: Math.round(os.uptime()),
    demo: false,
    cpu: { busy: cpu.busy, cores: cpu.cores, load, ncpu: os.cpus().length },
    gpu: { util: null, in_use_mb: null, alloc_mb: null },
    mem: {
      total_gb: Math.round((os.totalmem() / 1024 / 1024 / 1024) * 10) / 10,
      used_gb: Math.round(((os.totalmem() - os.freemem()) / 1024 / 1024 / 1024) * 10) / 10,
      free_gb: Math.round((os.freemem() / 1024 / 1024 / 1024) * 10) / 10,
      used_pct: Math.round(((os.totalmem() - os.freemem()) / os.totalmem()) * 1000) / 10,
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

export async function collectStats(config) {
  if (config.demo) {
    const stats = demoStats();
    pushHistory(stats);
    return stats;
  }
  if (config.studioMonitor?.enabled) {
    try {
      const result = await fetchJson(`${config.studioMonitor.baseUrl.replace(/\/$/, "")}/api/stats`);
      if (result.ok && result.body) {
        const stats = { ...result.body, demo: false, source: "studio-monitor" };
        pushHistory(stats);
        return stats;
      }
    } catch {
      // Fall through to local collectors.
    }
  }
  const stats = await collectLocal();
  pushHistory(stats);
  return stats;
}

export async function collectHistory(config) {
  if (config.demo) return demoHistory();
  if (config.studioMonitor?.enabled) {
    try {
      const result = await fetchJson(`${config.studioMonitor.baseUrl.replace(/\/$/, "")}/api/history`);
      if (result.ok && Array.isArray(result.body)) return result.body;
    } catch {
      // Use the in-memory ring.
    }
  }
  return history.slice();
}

export function startSampler(config) {
  const tick = () => {
    collectStats(config).catch(() => {});
  };
  tick();
  return setInterval(tick, 2000);
}
