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
  },
  {
    id: "qwen3-30b-a3b",
    name: "Qwen3 30B A3B",
    source: "lmstudio",
    type: "llm",
    quantization: "Q5_K_M",
    state: "not-loaded",
    maxContext: 32768,
    sizeGb: 18.1,
    architecture: "moe",
    architectureLabel: "MoE",
  },
  {
    id: "llama-3.1-8b-instruct",
    name: "Llama 3.1 8B Instruct",
    source: "litert",
    type: "llm",
    quantization: "Q4_0",
    state: "loaded",
    maxContext: 8192,
    sizeGb: 4.7,
    architecture: "dense",
    architectureLabel: "Dense",
  },
  {
    id: "studio-experimental-local",
    name: "studio-experimental-local",
    source: "litert",
    type: "llm",
    quantization: null,
    state: "not-loaded",
    maxContext: 4096,
    sizeGb: 3.2,
    architecture: "unknown",
    architectureLabel: "Unknown",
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
  const memPct = Math.max(30, Math.min(92, wave(61, 6, t, 0.4)));
  const usedGb = Math.round((128 * memPct) / 100 * 10) / 10;
  return {
    ts: now,
    iso: new Date(now).toISOString(),
    uptime_s: 86400 * 3 + (t % 3600),
    demo: true,
    cpu: { busy: cpu, cores: [cpu - 6, cpu + 4, cpu - 2, cpu + 8, cpu, cpu + 3, cpu - 4, cpu + 1], load: [1.4, 1.2, 1.1], ncpu: 16 },
    gpu: { util: gpu, in_use_mb: 18432, alloc_mb: 24576 },
    mem: {
      total_gb: 128,
      used_gb: usedGb,
      free_gb: Math.round((128 - usedGb) * 10) / 10,
      used_pct: memPct,
      app_gb: 42.1,
      wired_gb: 8.4,
      compressed_gb: 3.1,
      cached_gb: 18.6,
      pressure: memPct > 80 ? "warn" : "normal",
      swap: { total_mb: 8192, used_mb: 512, free_mb: 7680 },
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
      { name: "Macintosh HD", mount: "/", internal: true, total_gb: 994, free_gb: 412, used_gb: 582, used_pct: 58.6 },
      { name: "External SSD", mount: "/Volumes/WorkSSD", internal: false, total_gb: 1863, free_gb: 640, used_gb: 1223, used_pct: 65.6 },
    ],
    thermal: { state: "nominal", detail: "Sample thermal state" },
    lmstudio: {
      app_running: true,
      loaded: 1,
      models: 2,
      details: [
        { identifier: "gpt-oss-20b", model: "gpt-oss-20b", status: "loaded", size_gb: 12.4 },
        { identifier: "qwen3-30b-a3b", model: "Qwen3 30B A3B", status: "not-loaded", size_gb: 18.1 },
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
