import { escapeHtml, renderMarkdown } from "./markdown.js";

const state = {
  session: null,
  stats: null,
  history: [],
  models: [],
  services: [],
  actions: [],
  view: "health",
  chat: [],
  abort: null,
  series: { cpu: true, gpu: true },
};

const $ = (id) => document.getElementById(id);

function themePref() {
  const forced = new URLSearchParams(location.search).get("theme");
  if (forced === "light" || forced === "dark") return forced;
  return localStorage.getItem("studio-theme") || "";
}

function applyTheme(theme) {
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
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
}

function metric(label, value, detail) {
  return `<button type="button" class="metric"><span>${label}</span><strong>${value}</strong><small>${detail}</small></button>`;
}

function fmtBps(n) {
  if (n == null) return "—";
  if (n > 1e6) return `${(n / 1e6).toFixed(1)} MB/s`;
  if (n > 1e3) return `${(n / 1e3).toFixed(0)} KB/s`;
  return `${Math.round(n)} B/s`;
}

function renderHealth() {
  const s = state.stats;
  if (!s) return;
  $("health-age").textContent = `${s.demo ? "Sample data · " : ""}${new Date(s.ts).toLocaleTimeString()}`;
  $("metric-grid").innerHTML = [
    metric("CPU", `${s.cpu?.busy ?? "—"}%`, `${s.cpu?.ncpu ?? "—"} cores`),
    metric("GPU", s.gpu?.util == null ? "Unknown" : `${s.gpu.util}%`, s.gpu?.in_use_mb == null ? "No GPU sample" : `${s.gpu.in_use_mb} MB in use`),
    metric("Memory", `${s.mem?.used_pct ?? "—"}%`, `${s.mem?.used_gb ?? "—"} / ${s.mem?.total_gb ?? "—"} GB · ${s.mem?.pressure ?? "unknown"}`),
    metric("Swap", `${s.mem?.swap?.used_mb ?? "—"} MB`, `${s.mem?.swap?.free_mb ?? "—"} MB free`),
    metric("Network in", fmtBps(s.net?.in_bps), "receive"),
    metric("Network out", fmtBps(s.net?.out_bps), "send"),
    metric("Thermal", s.thermal?.state ?? "unknown", s.thermal?.detail ?? ""),
    metric("Uptime", `${Math.round((s.uptime_s || 0) / 3600)} h`, new Date(s.ts).toLocaleString()),
  ].join("");

  $("disk-list").innerHTML = (s.disk || []).map((disk) => `
    <button type="button" class="row" data-disk="${disk.mount}">
      <span>${escapeHtml(disk.name)}<br><small>${disk.internal ? "Internal" : "External"} · ${escapeHtml(disk.mount)}</small></span>
      <strong>${disk.used_pct}% · ${disk.free_gb} GB free</strong>
    </button>
  `).join("") || `<p class="muted">No disks reported.</p>`;

  const loaded = state.models.filter((model) => model.state === "loaded");
  $("loaded-list").innerHTML = loaded.map((model) => `
    <button type="button" class="row" data-model="${model.id}">
      <span>${escapeHtml(model.name)}</span>
      <span class="badge ${model.architecture}">${model.architectureLabel}</span>
    </button>
  `).join("") || `<p class="muted">No loaded models.</p>`;

  drawChart($("chart-compute"), [
    state.series.cpu ? { key: "cpu", color: "#1f7a72" } : null,
    state.series.gpu ? { key: "gpu", color: "#c9842a" } : null,
  ].filter(Boolean), $("chart-compute-readout"));
  drawChart($("chart-memory"), [
    { key: "mem_pct", color: "#3d6f8f" },
    { key: "swap_mb", color: "#9a5b12", scale: 0.05 },
  ], $("chart-memory-readout"));
}

function drawChart(canvas, series, readout) {
  const ctx = canvas.getContext("2d");
  const width = canvas.clientWidth || 640;
  const height = canvas.clientHeight || 220;
  canvas.width = width * devicePixelRatio;
  canvas.height = height * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const rows = state.history;
  if (!rows.length) {
    ctx.fillStyle = getComputedStyle(document.body).color;
    ctx.fillText("No history yet", 16, 28);
    return;
  }
  const pad = 16;
  series.forEach((item) => {
    ctx.beginPath();
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2;
    rows.forEach((row, index) => {
      const x = pad + (index / Math.max(1, rows.length - 1)) * (width - pad * 2);
      const raw = Number(row[item.key] ?? 0) * (item.scale || 1);
      const y = height - pad - (Math.max(0, Math.min(100, raw)) / 100) * (height - pad * 2);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });

  const pointAt = (clientX) => {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return rows[Math.round(ratio * (rows.length - 1))];
  };
  canvas.onpointermove = (event) => {
    const row = pointAt(event.clientX);
    if (!row) return;
    readout.textContent = `${row.iso || ""} · CPU ${row.cpu ?? "—"}% · GPU ${row.gpu ?? "—"}% · memory ${row.mem_pct ?? "—"}%`;
  };
  canvas.onkeydown = (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const row = rows[event.key === "ArrowLeft" ? 0 : rows.length - 1];
    readout.textContent = `${row.iso || ""} · CPU ${row.cpu ?? "—"}% · GPU ${row.gpu ?? "—"}% · memory ${row.mem_pct ?? "—"}%`;
  };
}

function renderModels() {
  $("model-grid").innerHTML = state.models.map((model) => `
    <button type="button" class="card" data-model="${model.id}">
      <h3>${escapeHtml(model.name)}</h3>
      <small>${escapeHtml(model.source)} · ${escapeHtml(model.state)}</small>
      <div><span class="badge ${model.architecture}">${model.architectureLabel}</span></div>
    </button>
  `).join("") || `<p class="muted">No models reachable.</p>`;
}

function renderServices() {
  $("service-grid").innerHTML = state.services.map((service) => `
    <button type="button" class="card" data-service="${service.id}">
      <h3>${escapeHtml(service.name)}</h3>
      <small>${service.localOnly ? "Local only" : "Tailnet or loopback"}</small>
      <div><span class="badge ${service.status}">${service.status}</span></div>
    </button>
  `).join("");
  $("action-note").textContent = state.session?.actionsEnabled
    ? "Actions are enabled. Each one still needs confirmation."
    : "Actions stay off until local config enables them.";
  $("action-list").innerHTML = state.actions.map((action) => `
    <button type="button" class="row" data-action="${action.id}" ${action.enabled ? "" : "disabled"}>
      <span>${action.title}</span>
      <small>${action.enabled ? "Ready" : "Disabled"}</small>
    </button>
  `).join("");
}

function fillChatSelectors() {
  const providers = state.session?.providers || [];
  $("chat-provider").innerHTML = providers.map((item) => `<option value="${item.id}">${item.name}</option>`).join("");
  const provider = $("chat-provider").value;
  const models = state.models.filter((model) => model.source === provider || (provider === "lmstudio" && model.source === "lmstudio"));
  $("chat-model").innerHTML = (models.length ? models : state.models).map((model) => (
    `<option value="${model.id}">${model.name} · ${model.architectureLabel}</option>`
  )).join("");
  const current = providers.find((item) => item.id === provider);
  $("omni-key-wrap").hidden = !current?.needsBrowserKey;
}

function renderTranscript() {
  $("transcript").innerHTML = state.chat.map((msg) => `
    <div class="msg ${msg.role}">
      <div class="bubble">${msg.role === "assistant" ? renderMarkdown(msg.content) : renderMarkdown(msg.content)}</div>
    </div>
  `).join("") || `<p class="muted">Start a chat with a local model.</p>`;
  $("transcript").scrollTop = $("transcript").scrollHeight;
}

function openDetail(html) {
  $("detail-body").innerHTML = html;
  $("detail").showModal();
}

async function refresh() {
  const [stats, history, models, services, actions] = await Promise.all([
    api("/api/stats"),
    api("/api/history"),
    api("/api/models"),
    api("/api/services"),
    api("/api/actions"),
  ]);
  state.stats = stats;
  state.history = history;
  state.models = models.models;
  state.services = services.services;
  state.actions = actions.actions;
  $("demo-banner").hidden = !stats.demo;
  renderHealth();
  renderModels();
  renderServices();
  fillChatSelectors();
}

async function sendChat(event) {
  event.preventDefault();
  const text = $("chat-input").value.trim();
  if (!text) return;
  state.chat.push({ role: "user", content: text });
  const assistant = { role: "assistant", content: "" };
  state.chat.push(assistant);
  $("chat-input").value = "";
  renderTranscript();
  $("stop-chat").disabled = false;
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
        const line = part.replace(/^data:\s*/, "");
        if (!line || line === "[DONE]") continue;
        try {
          const json = JSON.parse(line);
          if (json.error) assistant.content += `\n${json.error}`;
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) assistant.content += delta;
        } catch {
          assistant.content += line;
        }
        renderTranscript();
      }
    }
  } catch (error) {
    if (error.name !== "AbortError") assistant.content += `\n${error.message}`;
  } finally {
    $("stop-chat").disabled = true;
    state.abort = null;
    renderTranscript();
  }
}

async function confirmAction(actionId) {
  $("confirm-copy").textContent = `Run ${actionId}? This can interrupt a local service.`;
  const dialog = $("confirm");
  dialog.showModal();
  const result = await new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue), { once: true });
  });
  if (result !== "ok") return;
  const modelId = $("chat-model").value;
  await api("/api/actions", {
    method: "POST",
    body: JSON.stringify({ actionId, confirm: true, modelId }),
  });
  await refresh();
}

function bind() {
  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  });
  $("theme-toggle").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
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
  document.body.addEventListener("click", (event) => {
    const modelBtn = event.target.closest("[data-model]");
    if (modelBtn) {
      const model = state.models.find((item) => item.id === modelBtn.dataset.model);
      if (model) {
        openDetail(`<h2>${escapeHtml(model.name)}</h2><p>${escapeHtml(model.source)} · ${escapeHtml(model.state)}</p><p><span class="badge ${escapeHtml(model.architecture)}">${escapeHtml(model.architectureLabel)}</span></p><p>Context ${escapeHtml(model.maxContext ?? "unknown")} · ${escapeHtml(model.quantization || "quantization unknown")}</p>`);
      }
    }
    const serviceBtn = event.target.closest("[data-service]");
    if (serviceBtn) {
      const service = state.services.find((item) => item.id === serviceBtn.dataset.service);
      if (service) {
        const open = service.openUrl && /^https?:\/\//.test(service.openUrl) ? `<p><a href="${escapeHtml(service.openUrl)}">Open</a></p>` : "";
        openDetail(`<h2>${escapeHtml(service.name)}</h2><p>${escapeHtml(service.status)}</p><p>${escapeHtml(service.note || "")}</p>${open}`);
      }
    }
    const actionBtn = event.target.closest("[data-action]");
    if (actionBtn && !actionBtn.disabled) confirmAction(actionBtn.dataset.action);
  });
  $("chat-form").addEventListener("submit", sendChat);
  $("stop-chat").addEventListener("click", () => state.abort?.abort());
  $("new-chat").addEventListener("click", () => {
    state.abort?.abort();
    state.chat = [];
    renderTranscript();
  });
  $("chat-provider").addEventListener("change", fillChatSelectors);
}

async function boot() {
  applyTheme(themePref());
  const view = new URLSearchParams(location.search).get("view");
  if (view) setView(view);
  bind();
  state.session = await api("/api/session");
  await refresh();
  renderTranscript();
  setInterval(() => refresh().catch(() => {}), 4000);
}

boot().catch((error) => {
  $("health-age").textContent = error.message;
});
