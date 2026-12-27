import { fetchJson } from "./http.js";
import { decorateModel } from "./models.js";
import { demoModels, demoServices } from "./demo.js";

export async function listModels(config) {
  if (config.demo) return demoModels();
  const models = [];
  const map = config.modelArchMap || {};

  if (config.lmStudio?.enabled !== false && config.lmStudio?.baseUrl) {
    try {
      const result = await fetchJson(`${config.lmStudio.baseUrl.replace(/\/$/, "")}/api/v0/models`);
      const rows = result.body?.data || result.body?.models || (Array.isArray(result.body) ? result.body : []);
      for (const row of rows) models.push(decorateModel(row, "lmstudio", map));
    } catch {
      // LM Studio may be stopped.
    }
  }

  for (const server of config.openaiServers || []) {
    try {
      const result = await fetchJson(`${server.baseUrl.replace(/\/$/, "")}/v1/models`);
      const rows = result.body?.data || [];
      for (const row of rows) models.push(decorateModel(row, server.id, map));
    } catch {
      // Optional local server.
    }
  }
  return models;
}

export async function probeServices(config) {
  if (config.demo) return demoServices(config);
  const out = [];
  for (const service of config.services || []) {
    const started = Date.now();
    let status = "down";
    try {
      if (service.probeUrl) {
        const result = await fetchJson(service.probeUrl, { timeoutMs: 1800 });
        status = result.ok || result.status < 500 ? "up" : "down";
      }
    } catch {
      status = "down";
    }
    out.push({
      id: service.id,
      name: service.name,
      status,
      latencyMs: Date.now() - started,
      openUrl: service.localOnly || service.id === "hermes" ? null : service.openUrl || null,
      localOnly: Boolean(service.localOnly) || service.id === "hermes",
      note: service.note || (service.id === "hermes" ? "Local only. This console does not proxy or expose Hermes." : null),
      demo: false,
    });
  }
  return out;
}
