import { fetchJson, probeFetch } from "./http.js";
import { decorateModel } from "./models.js";
import { demoModels, demoServices } from "./demo.js";
import { isLoopbackUrl } from "./bind.js";

export async function listModels(config, { omnirouteKey = "" } = {}) {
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
      const listedAsLoaded = server.treatListedAsLoaded !== false;
      for (const row of rows) models.push(decorateModel(row, server.id, map, { listedAsLoaded }));
    } catch {
      // Optional local server.
    }
  }

  if (config.omniroute?.enabled && omnirouteKey) {
    try {
      const result = await fetchJson(`${config.omniroute.baseUrl.replace(/\/$/, "")}/v1/models`, {
        headers: { Authorization: `Bearer ${omnirouteKey}` },
      });
      const rows = result.body?.data || [];
      for (const row of rows) models.push(decorateModel(row, "omniroute", map, { listedAsLoaded: true }));
    } catch {
      // Key or gateway may be unavailable.
    }
  }
  return models;
}

export function probeStatusUp(status) {
  return (status >= 200 && status < 400) || status === 401 || status === 403;
}

function presentService(service, status, latencyMs, viewerLoopback) {
  const studioOnly = Boolean(service.openUrl && isLoopbackUrl(service.openUrl));
  const canOpen = service.openUrl && !service.localOnly && service.id !== "hermes" && (viewerLoopback || !studioOnly);
  return {
    id: service.id,
    name: service.name,
    status,
    latencyMs,
    openUrl: canOpen ? service.openUrl : null,
    studioOnly,
    localOnly: Boolean(service.localOnly) || service.id === "hermes",
    note:
      service.note ||
      (service.id === "hermes"
        ? "Local only. This console does not proxy or expose Hermes."
        : studioOnly && !viewerLoopback
          ? "Studio-only. Open this on the Mac itself."
          : null),
  };
}

export async function probeServices(config, { viewerLoopback = true } = {}) {
  if (config.demo) {
    return demoServices(config).map((service) => ({
      ...service,
      openUrl: service.openUrl && (viewerLoopback || !isLoopbackUrl(service.openUrl)) ? service.openUrl : null,
      studioOnly: Boolean(service.openUrl && isLoopbackUrl(service.openUrl)),
      note:
        service.note ||
        (service.openUrl && isLoopbackUrl(service.openUrl) && !viewerLoopback
          ? "Studio-only. Open this on the Mac itself."
          : service.note),
    }));
  }
  return Promise.all(
    (config.services || []).map(async (service) => {
      const started = Date.now();
      let status = "down";
      try {
        if (service.probeUrl) {
          const result = await probeFetch(service.probeUrl, { timeoutMs: 1800, probeHost: service.probeHost || "" });
          status = probeStatusUp(result.status) ? "up" : "down";
        }
      } catch {
        status = "down";
      }
      return { ...presentService(service, status, Date.now() - started, viewerLoopback), demo: false };
    }),
  );
}
