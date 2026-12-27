import os from "node:os";
import path from "node:path";
import { runCommand } from "./exec.js";
import { logLine } from "./log.js";

const audit = [];

export function resolveLmsBinary(config) {
  const configured = String(config.actions?.lmsBinary || "").trim();
  if (configured && !configured.includes("..")) return configured;
  return path.join(os.homedir(), ".lmstudio", "bin", "lms");
}

export function listActions(config) {
  const enabled = Boolean(config.actions?.enabled);
  const items = [];
  for (const agent of config.actions?.launchdAgents || []) {
    items.push({
      id: `restart:${agent.id}`,
      kind: "restart-agent",
      title: agent.title || `Restart ${agent.id}`,
      target: agent.id,
      enabled,
    });
  }
  return items;
}

export function readAudit() {
  return audit.slice(-50);
}

function record(entry) {
  audit.push({ ts: new Date().toISOString(), ...entry });
  logLine("info", "action", entry);
}

export async function runAction(config, body, models) {
  if (!config.actions?.enabled) {
    const error = new Error("Management actions are disabled");
    error.status = 403;
    throw error;
  }
  if (!body?.confirm) {
    const error = new Error("Confirmation required");
    error.status = 400;
    throw error;
  }
  const actionId = String(body.actionId || "");
  if (actionId.startsWith("restart:")) {
    const agentId = actionId.slice("restart:".length);
    const agent = (config.actions.launchdAgents || []).find((item) => item.id === agentId);
    if (!agent) {
      const error = new Error("Unknown launchd agent");
      error.status = 400;
      throw error;
    }
    if (config.demo) {
      record({ actionId, result: "demo", target: agent.id });
      return { ok: true, demo: true, message: `Sample restart of ${agent.title || agent.id}` };
    }
    const uid = process.getuid?.() ?? 501;
    const result = await runCommand("/bin/launchctl", ["kickstart", "-k", `gui/${uid}/${agent.label}`], { timeoutMs: 8000 });
    record({ actionId, result: result.code === 0 ? "ok" : "error", target: agent.id });
    if (result.code !== 0) {
      const error = new Error("launchctl did not complete");
      error.status = 500;
      throw error;
    }
    return { ok: true, message: `Restarted ${agent.title || agent.id}` };
  }

  if (actionId === "lmstudio:load" || actionId === "lmstudio:unload") {
    const modelId = String(body.modelId || "");
    const known = (models || []).find((model) => model.id === modelId && model.source === "lmstudio");
    if (!known) {
      const error = new Error("Unknown LM Studio model");
      error.status = 400;
      throw error;
    }
    const verb = actionId.endsWith("unload") ? "unload" : "load";
    if (config.demo) {
      record({ actionId, result: "demo", target: modelId });
      return { ok: true, demo: true, message: `Sample ${verb} of ${known.name}` };
    }
    const binary = resolveLmsBinary(config);
    const args = verb === "load" ? ["load", "--yes", modelId] : ["unload", modelId];
    const timeoutMs = verb === "load" ? 180000 : 60000;
    const result = await runCommand(binary, args, { timeoutMs });
    record({ actionId, result: result.code === 0 ? "ok" : "error", target: modelId });
    if (result.code !== 0) {
      const error = new Error(`lms ${verb} did not complete`);
      error.status = 500;
      throw error;
    }
    return { ok: true, message: `${verb} ${known.name}` };
  }

  const error = new Error("Unknown action");
  error.status = 400;
  throw error;
}
