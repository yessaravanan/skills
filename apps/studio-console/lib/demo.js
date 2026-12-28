const MODELS = [
  {
    id: "gpt-oss-20b",
    name: "gpt-oss-20b",
    source: "lmstudio",
    type: "llm",
    quantization: "Q4_K_M",
    state: "loaded",
    maxContext: 131072,
    sizeGb: 12.4,
    architecture: "moe",
    architectureLabel: "MoE",
    family: "gpt-oss",
  },
  {
    id: "gemma-4-26b-a4b",
    name: "gemma-4-26b-a4b",
    source: "lmstudio",
    type: "llm",
    quantization: "Q4_K_M",
    state: "not-loaded",
    maxContext: 32768,
    sizeGb: 16.2,
    architecture: "moe",
    architectureLabel: "MoE",
    family: "gemma",
  },
  {
    id: "qwen3.5-9b",
    name: "qwen3.5-9b",
    source: "litert",
    type: "llm",
    quantization: "Q4_0",
    state: "loaded",
    maxContext: 8192,
    sizeGb: 5.4,
    architecture: "dense",
    architectureLabel: "Dense",
    family: "qwen",
  },
  {
    id: "studio-experimental-local",
    name: "studio-experimental-local",
    source: "litert",
    type: "llm",
    quantization: null,
    state: "loaded",
    maxContext: 4096,
    sizeGb: 3.2,
    architecture: "unknown",
    architectureLabel: "Unknown",
    family: null,
  },
  {
    id: "text-embedding-nomic-embed-text-v1.5",
    name: "text-embedding-nomic-embed-text-v1.5",
    source: "lmstudio",
    type: "embeddings",
    quantization: "Q4_K_M",
    state: "not-loaded",
    maxContext: 2048,
    sizeGb: 0.3,
    architecture: "dense",
    architectureLabel: "Dense",
    family: null,
    embedding: true,
  },
];

function wave(base, spread, t, phase) {
  return Math.round((base + Math.sin(t / 7 + phase) * spread + Math.cos(t / 13 + phase) * (spread / 3)) * 10) / 10;
}

export function demoModels() {
  return MODELS.map((model) => ({ ...model }));
}

export function demoStats(now = Date.now()) {
  const t = Math.floor(now / 2000);
  const cpu = Math.max(4, Math.min(96, wave(28, 14, t, 0.2)));
  const gpu = Math.max(2, Math.min(98, wave(41, 18, t, 1.1)));
  const memPct = Math.max(30, Math.min(92, wave(58, 6, t, 0.4)));
  const usedGb = Math.round((64 * memPct) / 100 * 10) / 10;
  const swapUsed = Math.round(Math.max(512, Math.min(9000, wave(4200, 1800, t, 0.8))));
  const cores = Array.from({ length: 18 }, (_, index) => Math.max(2, Math.min(98, cpu + ((index % 5) - 2) * 3)));
  return {
    ts: now,
    iso: new Date(now).toISOString(),
    uptime_s: 86400 * 3 + (t % 3600),
    demo: true,
    cpu: { busy: cpu, cores, load: [1.4, 1.2, 1.1], ncpu: 18 },
    gpu: { util: gpu, in_use_mb: 18432, alloc_mb: 24576 },
    mem: {
      total_gb: 64,
      used_gb: usedGb,
      free_gb: Math.round((64 - usedGb) * 10) / 10,
      used_pct: memPct,
      app_gb: 22.4,
      wired_gb: 6.1,
      compressed_gb: 2.8,
      cached_gb: 9.6,
      pressure: memPct > 80 ? "warn" : "normal",
      swap: { total_mb: 10240, used_mb: swapUsed, free_mb: 10240 - swapUsed },
    },
    net: { in_bps: 240000 + (t % 9) * 18000, out_bps: 82000 + (t % 5) * 9000 },
    procs: {
      by_cpu: [
        { name: "LM Studio", cpu: 18.2, mem_mb: 14200 },
        { name: "litert-lm", cpu: 9.4, mem_mb: 6100 },
      ],
      by_mem: [
        { name: "LM Studio", cpu: 18.2, mem_mb: 14200 },
        { name: "litert-lm", cpu: 9.4, mem_mb: 6100 },
      ],
    },
    disk: [
      { name: "Macintosh HD", mount: "/System/Volumes/Data", internal: true, total_gb: 994, free_gb: 412, used_gb: 582, used_pct: 58.6 },
      { name: "External SSD", mount: "/Volumes/WorkSSD", internal: false, total_gb: 1863, free_gb: 640, used_gb: 1223, used_pct: 65.6 },
    ],
    thermal: { state: "nominal", detail: "Sample thermal state" },
    lmstudio: {
      app_running: true,
      loaded: 1,
      models: 2,
      details: [
        { identifier: "gpt-oss-20b", model: "gpt-oss-20b", status: "loaded", size_gb: 12.4 },
        { identifier: "gemma-4-26b-a4b", model: "gemma-4-26b-a4b", status: "not-loaded", size_gb: 16.2 },
      ],
      size_gb: 12.4,
    },
  };
}

export function demoHistory(now = Date.now(), points = 48) {
  const rows = [];
  for (let i = points - 1; i >= 0; i -= 1) {
    const ts = now - i * 5000;
    const stats = demoStats(ts);
    rows.push({
      ts,
      iso: stats.iso,
      cpu: stats.cpu.busy,
      gpu: stats.gpu.util,
      mem_pct: stats.mem.used_pct,
      mem_used_gb: stats.mem.used_gb,
      pressure: stats.mem.pressure,
      swap_mb: stats.mem.swap.used_mb,
      net_in: stats.net.in_bps,
      net_out: stats.net.out_bps,
      disk_free_gb: stats.disk[0].free_gb,
      thermal: stats.thermal.state,
      load1: stats.cpu.load[0],
      lm_loaded: stats.lmstudio.loaded,
    });
  }
  return rows;
}

export function demoServices(config) {
  return (config.services || []).map((service, index) => ({
    id: service.id,
    name: service.name,
    status: index === 2 ? "down" : "up",
    latencyMs: 8 + index * 3,
    openUrl: service.localOnly ? null : service.openUrl || null,
    localOnly: Boolean(service.localOnly),
    note: service.note || (service.localOnly ? "Local only." : null),
    demo: true,
  }));
}

export function demoChatChunks(prompt) {
  const text = `Sample reply for: ${prompt.slice(0, 80)}\n\nThis is **demo mode**. No model was called.`;
  return text.split(/(\s+)/).filter(Boolean);
}
