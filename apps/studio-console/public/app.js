import { escapeHtml, renderMarkdown } from "./markdown.js";

const state = {
  session: null,
  stats: null,
  history: [],
  models: [],
  omniModels: [],
  services: [],
  actions: [],
  view: "health",
  chat: [],
  abort: null,
  series: { cpu: true, gpu: true },
  chatProvider: "",
  chatModel: "",
  chartIndex: { compute: 0, memory: 0 },
  sourceKey: null,
  signatures: {},
  poll: null,
};

const $ = (id) => document.getElementById(id);

function themePref() {
  const forced = new URLSearchParams(location.search).get("theme");
  if (forced === "light" || forced === "dark") return forced;
  return localStorage.getItem("studio-theme") || "light";
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme === "dark" ? "dark" : "light";
}

function resolvedTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

const FAMILY_PATTERNS = [
  ["gpt-oss", /(?:^|[^a-z0-9])gpt[-_ ]?oss(?:$|[^a-z])/i],
  ["gemma", /(?:^|[^a-z0-9])gemma(?:$|[^a-z])/i],
  ["qwen", /(?:^|[^a-z0-9])qwen/i],
  ["nemotron", /(?:^|[^a-z0-9])nemotron/i],
  ["mistral", /(?:^|[^a-z0-9])(?:mistral|mixtral)/i],
  ["inkling", /(?:^|[^a-z0-9])inkling/i],
];

function modelFamily(id = "", name = "") {
  const haystack = `${id || ""} ${name || ""}`;
  for (const [family, pattern] of FAMILY_PATTERNS) {
    if (pattern.test(haystack)) return family;
  }
  return null;
}

function resolvedFamily(model) {
  if (!model || typeof model !== "object") return null;
  return model.family || modelFamily(model.id, model.name);
}

function modelArt(model) {
  const family = resolvedFamily(model);
  if (family) return `/art/${family}.webp`;
  const architecture = model && typeof model === "object" ? model.architecture : model;
  if (architecture === "moe") return "/art/moe.webp";
  if (architecture === "dense") return "/art/dense.webp";
  return "/art/unknown.webp";
}

function modelTint(model) {
  const family = resolvedFamily(model);
  if (family) return `tint-${family}`;
  return `tint-${model?.architecture || "unknown"}`;
}

function serviceArt(service) {
  const key = `${service.id || ""} ${service.name || ""}`.toLowerCase();
  if (key.includes("lm studio") || key.includes("lmstudio")) return "/art/lmstudio.webp";
  if (key.includes("omniroute")) return "/art/omniroute.webp";
  if (key.includes("hermes")) return "/art/hermes.webp";
  if (key.includes("switchboard")) return "/art/switchboard.webp";
  if (key.includes("litert")) return "/art/litert.webp";
  if (key.includes("studio monitor") || key.includes("studio-monitor")) return "/art/studio-monitor.webp";
  if (key.includes("learnharness") || key.includes("learn harness")) return "/art/learnharness.webp";
  return "/art/service.webp";
}

function clayIcon(src, alt) {
  return `<img class="clay" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}">`;
}

function meter(id, label, value, pct, tone, detail = "") {
  const width = Math.max(0, Math.min(100, Number(pct) || 0));
  return `<button type="button" class="meter" data-metric="${escapeHtml(id)}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong>${detail ? `<small class="meter-detail">${escapeHtml(detail)}</small>` : ""}<span class="meter-bar ${escapeHtml(tone)}"><i data-used="${escapeHtml(String(width))}"></i></span></button>`;
}

function providerLabel(source) {
  return state.session?.providers?.find((item) => item.id === source)?.name || source;
}

function changed(key, value) {
  const next = JSON.stringify(value);
  if (state.signatures[key] === next) return false;
  state.signatures[key] = next;
  return true;
}

function focusSnapshot() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  return {
    id: el.id || "",
    model: el.dataset?.model || "",
    service: el.dataset?.service || "",
    metric: el.dataset?.metric || "",
    disk: el.dataset?.disk || "",
    action: el.dataset?.action || "",
  };
}

function restoreFocus(snap) {
  if (!snap) return;
  let el = null;
  if (snap.id) el = document.getElementById(snap.id);
  else if (snap.model) el = document.querySelector(`[data-model="${CSS.escape(snap.model)}"]`);
  else if (snap.service) el = document.querySelector(`[data-service="${CSS.escape(snap.service)}"]`);
  else if (snap.metric) el = document.querySelector(`[data-metric="${CSS.escape(snap.metric)}"]`);
  else if (snap.disk) el = document.querySelector(`[data-disk="${CSS.escape(snap.disk)}"]`);
  else if (snap.action) el = document.querySelector(`[data-action="${CSS.escape(snap.action)}"]`);
  el?.focus?.();
}

function round(value, digits = 1) {
  if (value == null || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return number.toFixed(digits).replace(/\.0$/, "");
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.method && options.method !== "GET") {
    headers["Content-Type"] = "application/json";
    headers["X-CSRF-Token"] = state.session?.csrf || "";
  }
  const response = await fetch(path, { ...options, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(body.error || "Request failed");
  }
  const type = response.headers.get("content-type") || "";
  if (type.includes("application/json")) return response.json();
  return response;
}

function setView(view) {
  state.view = view;
  document.querySelectorAll(".view").forEach((el) => {
    const on = el.id === `view-${view}`;
    el.classList.toggle("is-active", on);
    el.hidden = !on;
  });
  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.view === view);
  });
  if (view === "health") requestAnimationFrame(() => renderHealth());
}

function glyph(name) {
  return `<span class="glyph"><svg class="icon" aria-hidden="true"><use href="#i-${escapeHtml(name)}"></use></svg></span>`;
}

function stateLabel(value) {
  if (value === "loaded") return "Loaded";
  if (value === "not-loaded") return "Not loaded";
  return value || "Unknown";
}

function formatUptime(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function gauge(pct) {
  const value = Math.max(0, Math.min(100, Number(pct) || 0));
  const circ = 2 * Math.PI * 34;
  const dash = `${(value / 100) * circ} ${circ}`;
  return `<svg class="gauge" viewBox="0 0 84 84" aria-hidden="true"><circle class="gauge-track" cx="42" cy="42" r="34"></circle><circle class="gauge-value" cx="42" cy="42" r="34" stroke-dasharray="${dash}"></circle></svg>`;
}

function hero(id, icon, label, value, detail, pct) {
  return `<button type="button" class="hero" data-metric="${escapeHtml(id)}"><span class="hero-copy"><span class="hero-label">${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(detail)}</small><canvas class="spark" data-spark="${escapeHtml(id)}" width="240" height="36"></canvas></span>${gauge(pct)}</button>`;
}

function stat(id, icon, label, value, detail) {
  return `<button type="button" class="stat" data-metric="${escapeHtml(id)}"><span>${glyph(icon)} ${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(detail)}</small></button>`;
}

function fmtBps(n) {
  if (n == null) return "—";
  if (n > 1e6) return `${(n / 1e6).toFixed(1)} MB/s`;
  if (n > 1e3) return `${(n / 1e3).toFixed(0)} KB/s`;
  return `${Math.round(n)} B/s`;
}

function sampleTime(ts) {
  const date = new Date(ts);
  return Number.isNaN(date.getTime()) ? "unknown time" : date.toLocaleTimeString();
}

function sampleStamp(row) {
  if (row?.ts != null) return sampleTime(row.ts);
  if (row?.iso) return sampleTime(row.iso);
  return "unknown time";
}

function growComposer() {
  const input = $("chat-input");
  input.style.height = "auto";
  input.style.height = `${Math.min(140, input.scrollHeight)}px`;
}

function updateChatArch() {
  const badge = $("chat-arch");
  const model = currentModels().find((item) => item.id === $("chat-model").value);
  if (!model) {
    badge.hidden = true;
    return;
  }
  badge.hidden = false;
  badge.className = `badge ${model.architecture || "unknown"}`;
  badge.textContent = model.architectureLabel || "Unknown";
}

function renderHealth() {
  const s = state.stats;
  if (!s) return;
  $("health-age").textContent = sampleTime(s.ts);
  $("hero-meters").innerHTML = `
    <p class="hero-kicker">Mac Studio</p>
    <p class="hero-status"><i></i>${s.demo ? "Sample" : "Online"}</p>
    ${meter("cpu", "CPU", `${round(s.cpu?.busy)}%`, s.cpu?.busy, "cpu", s.cpu?.ncpu ? `${s.cpu.ncpu} cores` : "")}
    ${meter("gpu", "GPU", s.gpu?.util == null ? "Unknown" : `${round(s.gpu.util)}%`, s.gpu?.util, "gpu", s.gpu?.in_use_mb != null ? `${round(s.gpu.in_use_mb / 1024, 1)} GB in use` : "")}
    ${meter("mem", "Memory", `${round(s.mem?.used_pct)}%`, s.mem?.used_pct, "mem", s.mem ? `${round(s.mem.used_gb, 1)} / ${round(s.mem.total_gb, 1)} GB · ${s.mem.pressure || "normal"} pressure` : "")}
  `;
  $("hero-meters").querySelectorAll("[data-used]").forEach((bar) => {
    bar.style.width = `${Math.max(0, Math.min(100, Number(bar.dataset.used) || 0))}%`;
  });
  $("stat-strip").innerHTML = [
    stat("swap", "swap", "Swap", `${round(s.mem?.swap?.used_mb, 0)} MB`, `${round(s.mem?.swap?.free_mb, 0)} MB free`),
    stat("net-in", "net", "Network in", fmtBps(s.net?.in_bps), "Receive"),
    stat("net-out", "net", "Network out", fmtBps(s.net?.out_bps), "Send"),
    stat("thermal", "thermal", "Thermal", s.thermal?.state ?? "unknown", s.thermal?.detail ?? ""),
    stat("uptime", "uptime", "Uptime", formatUptime(s.uptime_s), "Since boot"),
  ].join("");
  $("disk-list").innerHTML = (s.disk || []).map((disk) => `
    <button type="button" class="disk" data-disk="${escapeHtml(disk.mount)}">
      <span class="disk-top">${clayIcon("/art/disk.webp", "")}<span>${escapeHtml(disk.name)}<br><small>${escapeHtml(disk.internal ? "Internal" : "External")} · ${escapeHtml(disk.mount)}</small></span><strong>${escapeHtml(round(disk.used_pct))}% · ${escapeHtml(round(disk.free_gb))} GB free</strong></span>
      <span class="bar"><i data-used="${escapeHtml(round(disk.used_pct))}"></i></span>
    </button>
  `).join("") || `<p class="muted">No disks reported.</p>`;
  $("disk-list").querySelectorAll("[data-used]").forEach((bar) => {
    bar.style.width = `${Math.max(0, Math.min(100, Number(bar.dataset.used) || 0))}%`;
  });

  const loaded = state.models.filter((model) => model.state === "loaded");
  $("loaded-list").innerHTML = loaded.map((model) => `
    <button type="button" class="row" data-model="${escapeHtml(model.id)}">
      <span class="row-main">${clayIcon(modelArt(model), "")}<span>${escapeHtml(model.name)}</span></span>
      <span class="badge ${escapeHtml(model.architecture)}">${escapeHtml(model.architectureLabel)}</span>
    </button>
  `).join("") || `<p class="muted">No loaded models.</p>`;

  drawChart($("chart-compute"), "compute", [
    state.series.cpu ? { key: "cpu", color: "#f0a15a", max: 100 } : null,
    state.series.gpu ? { key: "gpu", color: "#6aa7e8", max: 100 } : null,
  ].filter(Boolean), $("chart-compute-readout"), formatCompute);
  const swapMax = Math.max(1024, ...state.history.map((row) => Number(row.swap_mb) || 0), Number(s.mem?.swap?.total_mb) || 0);
  drawChart($("chart-memory"), "memory", [
    { key: "mem_pct", color: "#9b86d6", max: 100 },
    { key: "swap_mb", color: "#d9894b", max: swapMax },
  ], $("chart-memory-readout"), formatMemory);
}

function formatCompute(row) {
  return `${sampleStamp(row)} · CPU ${round(row.cpu)}% · GPU ${round(row.gpu)}%`;
}

function formatMemory(row) {
  return `${sampleStamp(row)} · memory ${round(row.mem_pct)}% · swap ${round(row.swap_mb, 0)} MB`;
}

function drawSpark(id, key) {
  const canvas = document.querySelector(`[data-spark="${id}"]`);
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const width = canvas.clientWidth || 240;
  const height = canvas.clientHeight || 36;
  canvas.width = width * devicePixelRatio;
  canvas.height = height * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const rows = state.history;
  if (rows.length < 2) return;
  const values = rows.map((row) => Number(row[key]));
  const finite = values.filter((value) => Number.isFinite(value));
  if (!finite.length) return;
  const max = Math.max(100, ...finite);
  ctx.beginPath();
  values.forEach((value, index) => {
    const x = (index / Math.max(1, values.length - 1)) * width;
    const y = height - ((Number.isFinite(value) ? value : 0) / max) * (height - 4) - 2;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#0f766e";
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawChart(canvas, name, series, readout, format) {
  const ctx = canvas.getContext("2d");
  const width = canvas.clientWidth || 640;
  const height = canvas.clientHeight || 220;
  canvas.width = width * devicePixelRatio;
  canvas.height = height * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const rows = state.history;
  const ink = getComputedStyle(document.body).color;
  if (!rows.length) {
    ctx.fillStyle = ink;
    ctx.fillText("No history yet", 16, 28);
    return;
  }
  const pad = { l: 36, r: 12, t: 12, b: 24 };
  ctx.strokeStyle = "rgba(127,127,127,.35)";
  ctx.fillStyle = ink;
  ctx.font = "11px sans-serif";
  for (let i = 0; i <= 2; i += 1) {
    const y = pad.t + ((height - pad.t - pad.b) * i) / 2;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(width - pad.r, y);
    ctx.stroke();
  }
  ctx.fillText("100", 6, pad.t + 8);
  ctx.fillText("0", 16, height - pad.b);
  series.forEach((item) => {
    const points = rows.map((row, index) => {
      const x = pad.l + (index / Math.max(1, rows.length - 1)) * (width - pad.l - pad.r);
      const raw = Number(row[item.key] ?? 0);
      const ratio = Math.max(0, Math.min(1, raw / item.max));
      const y = height - pad.b - ratio * (height - pad.t - pad.b);
      return { x, y };
    });
    ctx.beginPath();
    points.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else {
        const prev = points[index - 1];
        const cx = (prev.x + point.x) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, cx, (prev.y + point.y) / 2);
        ctx.quadraticCurveTo(point.x, point.y, point.x, point.y);
      }
    });
    ctx.lineTo(points.at(-1).x, height - pad.b);
    ctx.lineTo(points[0].x, height - pad.b);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, pad.t, 0, height - pad.b);
    fill.addColorStop(0, `${item.color}55`);
    fill.addColorStop(1, `${item.color}00`);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.beginPath();
    points.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else {
        const prev = points[index - 1];
        const cx = (prev.x + point.x) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, cx, (prev.y + point.y) / 2);
        ctx.quadraticCurveTo(point.x, point.y, point.x, point.y);
      }
    });
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  });
  const index = Math.max(0, Math.min(rows.length - 1, state.chartIndex[name] ?? rows.length - 1));
  const cursorX = pad.l + (index / Math.max(1, rows.length - 1)) * (width - pad.l - pad.r);
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(cursorX, pad.t);
  ctx.lineTo(cursorX, height - pad.b);
  ctx.stroke();

  const show = (next) => {
    state.chartIndex[name] = next;
    readout.textContent = format(rows[next]);
    drawChart(canvas, name, series, readout, format);
  };
  const tip = $(`chart-${name}-tip`);
  canvas.onpointermove = (event) => {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const next = Math.round(ratio * (rows.length - 1));
    state.chartIndex[name] = next;
    readout.textContent = format(rows[next]);
    if (tip) {
      tip.hidden = false;
      tip.textContent = format(rows[next]);
      tip.style.left = `${Math.min(rect.width - 180, Math.max(8, event.clientX - rect.left + 12))}px`;
      tip.style.top = `${Math.max(8, event.clientY - rect.top - 28)}px`;
    }
  };
  canvas.onpointerleave = () => {
    if (tip) tip.hidden = true;
  };
  canvas.onkeydown = (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const delta = event.key === "ArrowLeft" ? -1 : 1;
    show(Math.max(0, Math.min(rows.length - 1, index + delta)));
  };
}

function renderModels() {
  $("model-grid").innerHTML = state.models.map((model) => `
    <button type="button" class="tile ${escapeHtml(modelTint(model))}" data-model="${escapeHtml(model.id)}">
      ${clayIcon(modelArt(model), model.architectureLabel)}
      <h3>${escapeHtml(model.name)}</h3>
      <small>${escapeHtml(providerLabel(model.source))} · ${escapeHtml(model.maxContext ? `${model.maxContext.toLocaleString()} context` : "Context unknown")} · ${escapeHtml(model.quantization || "Quant unknown")}</small>
      <span class="meta">
        <span class="badge ${escapeHtml(model.state === "loaded" ? "loaded" : "idle")}"><i class="loaded-dot ${model.state === "loaded" ? "on" : ""}"></i>${escapeHtml(stateLabel(model.state))}</span>
        <span class="badge ${escapeHtml(model.architecture)}">${escapeHtml(model.architectureLabel)}</span>
      </span>
    </button>
  `).join("") || `<p class="muted">No models reachable.</p>`;
}

function renderServices() {
  $("service-grid").innerHTML = state.services.map((service) => {
    const canOpen = Boolean(service.openUrl && /^https?:\/\//.test(service.openUrl) && service.status === "up");
    const open = canOpen
      ? `<a class="open-link" href="${escapeHtml(service.openUrl)}" target="_blank" rel="noopener noreferrer"><svg class="icon" aria-hidden="true"><use href="#i-open"></use></svg>Open</a>`
      : service.openUrl
        ? `<span class="open-link is-disabled" aria-disabled="true"><svg class="icon" aria-hidden="true"><use href="#i-open"></use></svg>Open</span>`
        : `<span class="open-slot" aria-hidden="true"></span>`;
    const note = service.localOnly ? "Local only" : service.studioOnly && !service.openUrl ? "Open on the Studio" : service.status === "up" ? "Reachable" : "Not reachable";
    return `<article class="tile service-tile tint-service">
      <button type="button" class="service-main" data-service="${escapeHtml(service.id)}">
        ${clayIcon(serviceArt(service), service.name)}
        <h3>${escapeHtml(service.name)}</h3>
        <small>${escapeHtml(note)}</small>
        <span class="service-status"><span class="badge ${escapeHtml(service.status)}"><i class="status-dot ${escapeHtml(service.status)}"></i>${escapeHtml(service.status === "up" ? "Up" : service.status === "down" ? "Down" : service.status)}</span></span>
      </button>
      ${open}
    </article>`;
  }).join("");
  $("action-note").textContent = state.session?.actionsEnabled
    ? "Restart actions are enabled. Load and unload live on each LM Studio model."
    : "Actions stay off until local config enables them.";
  $("action-list").innerHTML = state.actions.map((action) => `
    <button type="button" class="row" data-action="${escapeHtml(action.id)}" ${action.enabled ? "" : "disabled"}>
      <span>${escapeHtml(action.title)}</span>
      <small>${escapeHtml(action.enabled ? "Ready" : "Disabled")}</small>
    </button>
  `).join("");
}

function isEmbeddingModel(model) {
  if (model?.embedding) return true;
  const type = String(model?.type || "").trim().toLowerCase();
  const id = String(model?.id || model?.name || "").trim().toLowerCase();
  const stem = id.split("/").pop();
  return type === "embeddings" || type === "embedding" || id.startsWith("text-embedding") || stem.startsWith("text-embedding");
}

function currentModels() {
  const provider = $("chat-provider").value;
  const models = provider === "omniroute" ? state.omniModels : state.models.filter((model) => model.source === provider);
  return models.filter((model) => !isEmbeddingModel(model));
}

function modelOptionLabel(model) {
  return `${model.name} · ${model.architectureLabel}`;
}

function syncChatModelLabels(expanded = document.activeElement === $("chat-model")) {
  const select = $("chat-model");
  const models = currentModels();
  for (const option of select.options) {
    const model = models.find((item) => item.id === option.value);
    if (!model) continue;
    option.textContent = expanded || option.value !== select.value ? modelOptionLabel(model) : model.name;
  }
}

function fillChatSelectors() {
  const providers = state.session?.providers || [];
  const providerSelect = $("chat-provider");
  const modelSelect = $("chat-model");
  const keepProvider = state.chatProvider || providerSelect.value;
  const keepModel = state.chatModel || modelSelect.value;
  const providerHtml = providers.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join("");
  if (providerSelect.innerHTML !== providerHtml) providerSelect.innerHTML = providerHtml;
  if ([...providerSelect.options].some((option) => option.value === keepProvider)) providerSelect.value = keepProvider;
  state.chatProvider = providerSelect.value;
  const models = currentModels();
  const modelKey = models.map((model) => `${model.id}\t${model.name}\t${model.architectureLabel}`).join("\n") || "none";
  const modelHtml = models.map((model) => (
    `<option value="${escapeHtml(model.id)}">${escapeHtml(modelOptionLabel(model))}</option>`
  )).join("") || `<option value="">No models for this provider</option>`;
  if (modelSelect.dataset.key !== modelKey) {
    modelSelect.innerHTML = modelHtml;
    modelSelect.dataset.key = modelKey;
  }
  if ([...modelSelect.options].some((option) => option.value === keepModel)) modelSelect.value = keepModel;
  else {
    const loaded = models.find((model) => model.state === "loaded");
    if (loaded) modelSelect.value = loaded.id;
  }
  state.chatModel = modelSelect.value;
  syncChatModelLabels();
  updateChatArch();
  const current = providers.find((item) => item.id === providerSelect.value);
  $("omni-key-wrap").hidden = !current?.needsBrowserKey;
}

function renderTranscript() {
  $("transcript").innerHTML = state.chat.map((msg) => `
    <div class="msg ${escapeHtml(msg.role)}">
      <div class="bubble">${msg.thinking ? `<div class="think">${renderMarkdown(msg.thinking)}</div>` : ""}${renderMarkdown(msg.content)}</div>
    </div>
  `).join("") || `<div class="empty-chat"><p>Ask a local model on this Studio.</p><div class="starters"><button type="button" data-prompt="Summarize the loaded models">Summarize the loaded models</button><button type="button" data-prompt="What should I check if memory pressure rises?">What should I check if memory pressure rises?</button><button type="button" data-prompt="Draft a short status note for this Studio">Draft a short status note for this Studio</button></div></div>`;
  $("transcript").scrollTop = $("transcript").scrollHeight;
}

function openDetail(html, source) {
  state.sourceKey = source
    ? {
        model: source.dataset?.model || "",
        service: source.dataset?.service || "",
        metric: source.dataset?.metric || "",
        disk: source.dataset?.disk || "",
      }
    : null;
  $("detail-body").innerHTML = html;
  const dialog = $("detail");
  dialog.classList.toggle("expanding", !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  dialog.showModal();
}

function closeDetail() {
  $("detail").close();
  restoreFocus(state.sourceKey);
}

function metricDetail(id, source) {
  const s = state.stats;
  if (!s) return;
  if (id === "cpu") {
    const cores = (s.cpu?.cores || []).map((value, index) => `<li>Core ${escapeHtml(index + 1)}: ${escapeHtml(round(value))}%</li>`).join("");
    openDetail(`<h2>CPU</h2><p>${escapeHtml(round(s.cpu?.busy))}% busy across ${escapeHtml(s.cpu?.ncpu)} cores.</p><ul>${cores}</ul>`, source);
    return;
  }
  if (id === "mem" || id === "swap") {
    openDetail(`<h2>Memory</h2><p>Used ${escapeHtml(round(s.mem?.used_gb))} GB of ${escapeHtml(round(s.mem?.total_gb))} GB.</p><p>App ${escapeHtml(round(s.mem?.app_gb))} · wired ${escapeHtml(round(s.mem?.wired_gb))} · compressed ${escapeHtml(round(s.mem?.compressed_gb))} · cached ${escapeHtml(round(s.mem?.cached_gb))}</p><p>Swap ${escapeHtml(round(s.mem?.swap?.used_mb, 0))} MB used.</p>`, source);
    return;
  }
  if (id === "gpu") {
    openDetail(`<h2>GPU</h2><p>Utilisation ${escapeHtml(s.gpu?.util == null ? "Unknown" : `${round(s.gpu.util)}%`)}</p><p>${escapeHtml(round(s.gpu?.in_use_mb, 0))} MB in use, ${escapeHtml(round(s.gpu?.alloc_mb, 0))} MB allocated.</p>`, source);
    return;
  }
  if (id === "net-in" || id === "net-out") {
    openDetail(`<h2>Network</h2><p>Receive ${escapeHtml(fmtBps(s.net?.in_bps))}</p><p>Send ${escapeHtml(fmtBps(s.net?.out_bps))}</p><p>Sampled ${escapeHtml(sampleTime(s.ts))}</p>`, source);
    return;
  }
  if (id === "thermal") {
    openDetail(`<h2>Thermal</h2><p>${escapeHtml(s.thermal?.state ?? "unknown")}</p><p>${escapeHtml(s.thermal?.detail || "No thermal detail")}</p>`, source);
    return;
  }
  if (id === "uptime") {
    openDetail(`<h2>Uptime</h2><p>${escapeHtml(formatUptime(s.uptime_s))}</p><p>Since boot</p>`, source);
    return;
  }
  openDetail(`<h2>${escapeHtml(id)}</h2><p>No extra detail for this reading.</p>`, source);
}

async function refresh() {
  const [stats, history, models, services, actions] = await Promise.all([
    api("/api/stats"),
    api("/api/history"),
    api("/api/models"),
    api("/api/services"),
    api("/api/actions"),
  ]);
  const focus = focusSnapshot();
  state.stats = stats;
  state.history = history;
  state.models = models.models;
  state.services = services.services;
  state.actions = actions.actions;
  $("demo-banner").hidden = !stats.demo;
  if (changed("health", { stats, history, loaded: models.models.filter((model) => model.state === "loaded") })) renderHealth();
  if (changed("models", models.models)) renderModels();
  if (changed("services", {
    services: services.services.map(({ latencyMs, ...service }) => service),
    actions: actions.actions,
  })) renderServices();
  fillChatSelectors();
  restoreFocus(focus);
}

function parseSseChunk(part) {
  const data = part
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .join("\n");
  return data;
}

async function sendChat(event) {
  event.preventDefault();
  const text = $("chat-input").value.trim();
  if (!text) return;
  state.chat.push({ role: "user", content: text });
  const assistant = { role: "assistant", content: "", thinking: "" };
  state.chat.push(assistant);
  $("chat-input").value = "";
  growComposer();
  renderTranscript();
  $("stop-chat").hidden = false;
  state.abort = new AbortController();
  try {
    const headers = {
      "Content-Type": "application/json",
      "X-CSRF-Token": state.session.csrf,
    };
    const provider = $("chat-provider").value;
    if (provider === "omniroute") headers["X-OmniRoute-Key"] = $("omni-key").value;
    const response = await fetch("/api/chat", {
      method: "POST",
      headers,
      body: JSON.stringify({
        provider,
        model: $("chat-model").value,
        messages: state.chat.filter((msg) => msg !== assistant).map(({ role, content }) => ({ role, content })),
      }),
      signal: state.abort.signal,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ error: "Chat failed" }));
      throw new Error(body.error || "Chat failed");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop();
      for (const part of parts) {
        const data = parseSseChunk(part);
        if (!data || data === "[DONE]") continue;
        try {
          const json = JSON.parse(data);
          if (json.error) assistant.content += `\n${json.error}`;
          const delta = json.choices?.[0]?.delta || {};
          if (delta.reasoning_content || delta.reasoning) assistant.thinking += delta.reasoning_content || delta.reasoning;
          if (delta.content) assistant.content += delta.content;
        } catch {
          assistant.content += data;
        }
        renderTranscript();
      }
    }
  } catch (error) {
    if (error.name === "AbortError") {
      if (!assistant.content && !assistant.thinking) assistant.content = "Stopped.";
    } else {
      assistant.content += `\n${error.message}`;
    }
  } finally {
    $("stop-chat").hidden = true;
    state.abort = null;
    renderTranscript();
  }
}

async function confirmAction(actionId, copy, extra = {}) {
  $("confirm-copy").textContent = copy;
  const dialog = $("confirm");
  dialog.showModal();
  const result = await new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue), { once: true });
  });
  if (result !== "ok") return;
  $("action-error").hidden = true;
  try {
    await api("/api/actions", {
      method: "POST",
      body: JSON.stringify({ actionId, confirm: true, ...extra }),
    });
    await refresh();
  } catch (error) {
    $("action-error").hidden = false;
    $("action-error").textContent = error.message;
    openDetail(`<h2>Action failed</h2><p>${escapeHtml(error.message)}</p>`);
  }
}

async function loadOmniModels() {
  const key = $("omni-key").value;
  if (!key) {
    state.omniModels = [];
    fillChatSelectors();
    return;
  }
  try {
    const result = await api("/api/provider-models", {
      method: "POST",
      headers: { "X-OmniRoute-Key": key },
      body: JSON.stringify({ provider: "omniroute" }),
    });
    state.omniModels = (result.models || []).filter((model) => model.source === "omniroute");
  } catch (error) {
    state.omniModels = [];
    $("action-error").hidden = false;
    $("action-error").textContent = error.message;
  }
  fillChatSelectors();
}

function bind() {
  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  });
  $("theme-toggle").addEventListener("click", () => {
    const next = resolvedTheme() === "dark" ? "light" : "dark";
    localStorage.setItem("studio-theme", next);
    applyTheme(next);
    renderHealth();
  });
  document.querySelectorAll("[data-series]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.series[btn.dataset.series] = !state.series[btn.dataset.series];
      btn.classList.toggle("is-on", state.series[btn.dataset.series]);
      renderHealth();
    });
  });
  $("detail-close").addEventListener("click", closeDetail);
  $("detail").addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDetail();
  });
  document.body.addEventListener("click", (event) => {
    const metricBtn = event.target.closest("[data-metric]");
    if (metricBtn) metricDetail(metricBtn.dataset.metric, metricBtn);
    const diskBtn = event.target.closest("[data-disk]");
    if (diskBtn) {
      const disk = state.stats?.disk?.find((item) => item.mount === diskBtn.dataset.disk);
      if (disk) {
        openDetail(`<h2>${escapeHtml(disk.name)}</h2><p>${escapeHtml(disk.mount)}</p><p>${escapeHtml(round(disk.used_gb))} GB used of ${escapeHtml(round(disk.total_gb))} GB · ${escapeHtml(round(disk.free_gb))} GB free</p>`, diskBtn);
      }
    }
    const modelBtn = event.target.closest("[data-model]");
    if (modelBtn) {
      const model = state.models.find((item) => item.id === modelBtn.dataset.model);
      if (model) {
        const actions = model.source === "lmstudio" && state.session?.actionsEnabled
          ? `<p><button type="button" class="primary" data-model-action="${escapeHtml(model.state === "loaded" ? "lmstudio:unload" : "lmstudio:load")}" data-model-id="${escapeHtml(model.id)}">${escapeHtml(model.state === "loaded" ? "Unload" : "Load")} ${escapeHtml(model.name)}</button></p>`
          : "";
        openDetail(`<h2>${escapeHtml(model.name)}</h2><p>${escapeHtml(providerLabel(model.source))} · ${escapeHtml(stateLabel(model.state))}</p><p><span class="badge ${escapeHtml(model.architecture)}">${escapeHtml(model.architectureLabel)}</span></p><p>Context ${escapeHtml(model.maxContext ?? "unknown")} · ${escapeHtml(model.quantization || "quantization unknown")}</p>${actions}`, modelBtn);
      }
    }
    const modelAction = event.target.closest("[data-model-action]");
    if (modelAction) {
      const model = state.models.find((item) => item.id === modelAction.dataset.modelId);
      confirmAction(modelAction.dataset.modelAction, `${modelAction.dataset.modelAction.endsWith("unload") ? "Unload" : "Load"} ${model?.name || "this model"}?`, { modelId: modelAction.dataset.modelId });
    }
    const serviceBtn = event.target.closest("[data-service]");
    if (serviceBtn) {
      const service = state.services.find((item) => item.id === serviceBtn.dataset.service);
      if (service) {
        const open = service.openUrl && /^https?:\/\//.test(service.openUrl) && service.status === "up"
          ? `<p><a href="${escapeHtml(service.openUrl)}" target="_blank" rel="noopener noreferrer">Open</a></p>`
          : "";
        openDetail(`<h2>${escapeHtml(service.name)}</h2><p>${escapeHtml(service.status === "up" ? "Up" : service.status === "down" ? "Down" : service.status)}</p><p>${escapeHtml(service.note || "")}</p>${open}`, serviceBtn);
      }
    }
    const actionBtn = event.target.closest("[data-action]");
    if (actionBtn && !actionBtn.disabled) confirmAction(actionBtn.dataset.action, `Run ${actionBtn.textContent.trim()}?`);
    const promptBtn = event.target.closest("[data-prompt]");
    if (promptBtn) {
      $("chat-input").value = promptBtn.dataset.prompt;
      growComposer();
      $("chat-input").focus();
    }
  });
  $("chat-form").addEventListener("submit", sendChat);
  $("chat-input").addEventListener("input", growComposer);
  $("chat-input").addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    if (!window.matchMedia("(min-width: 900px)").matches) return;
    event.preventDefault();
    $("chat-form").requestSubmit();
  });
  window.addEventListener("resize", () => {
    if (state.view === "health") renderHealth();
  });
  $("stop-chat").addEventListener("click", () => state.abort?.abort());
  $("new-chat").addEventListener("click", () => {
    state.abort?.abort();
    state.chat = [];
    renderTranscript();
  });
  $("chat-provider").addEventListener("change", () => {
    state.chatProvider = $("chat-provider").value;
    state.chatModel = "";
    fillChatSelectors();
    if (state.chatProvider === "omniroute") loadOmniModels();
  });
  $("chat-model").addEventListener("pointerdown", () => syncChatModelLabels(true));
  $("chat-model").addEventListener("focus", () => syncChatModelLabels(true));
  $("chat-model").addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === " " || event.key === "Enter") {
      syncChatModelLabels(true);
    }
  });
  $("chat-model").addEventListener("blur", () => syncChatModelLabels(false));
  $("chat-model").addEventListener("change", () => {
    state.chatModel = $("chat-model").value;
    updateChatArch();
    syncChatModelLabels(false);
  });
  $("omni-key").addEventListener("change", loadOmniModels);
}

async function boot() {
  applyTheme(themePref());
  const view = new URLSearchParams(location.search).get("view");
  if (view) setView(view);
  bind();
  state.session = await api("/api/session");
  await refresh();
  renderTranscript();
  const startPoll = () => {
    if (state.poll) return;
    state.poll = setInterval(() => {
      if (!document.hidden) refresh().catch(() => {});
    }, 4000);
  };
  const stopPoll = () => {
    clearInterval(state.poll);
    state.poll = null;
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopPoll();
    else {
      refresh().catch(() => {});
      startPoll();
    }
  });
  if (!document.hidden) startPoll();
}

boot().catch((error) => {
  $("health-age").textContent = error.message;
});
