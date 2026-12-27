import { fetchStream } from "./http.js";
import { demoChatChunks } from "./demo.js";
import { logLine } from "./log.js";

function providerBase(config, provider) {
  if (provider === "lmstudio") return config.lmStudio?.baseUrl;
  if (provider === "omniroute") {
    if (!config.omniroute?.enabled) return null;
    return config.omniroute.baseUrl;
  }
  const server = (config.openaiServers || []).find((item) => item.id === provider && item.chat !== false);
  return server?.baseUrl || null;
}

export function chatProviders(config) {
  const providers = [];
  if (config.lmStudio?.enabled !== false) {
    providers.push({ id: "lmstudio", name: "LM Studio", needsBrowserKey: false });
  }
  for (const server of config.openaiServers || []) {
    if (server.chat === false) continue;
    providers.push({ id: server.id, name: server.name, needsBrowserKey: false });
  }
  if (config.omniroute?.enabled) {
    providers.push({ id: "omniroute", name: config.omniroute.name || "OmniRoute", needsBrowserKey: true });
  }
  return providers;
}

export async function streamChat(config, body, req, res) {
  const provider = String(body.provider || "");
  const model = String(body.model || "");
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!provider || !model || !messages.length) {
    const error = new Error("provider, model, and messages are required");
    error.status = 400;
    throw error;
  }
  if (messages.length > 40) {
    const error = new Error("Too many messages");
    error.status = 400;
    throw error;
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
    Connection: "keep-alive",
  });

  if (config.demo) {
    const prompt = String(messages.at(-1)?.content || "");
    for (const chunk of demoChatChunks(prompt)) {
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`);
      await new Promise((resolve) => setTimeout(resolve, 18));
    }
    res.write("data: [DONE]\n\n");
    res.end();
    return;
  }

  const base = providerBase(config, provider);
  if (!base) {
    res.write(`data: ${JSON.stringify({ error: "Unknown or disabled provider" })}\n\n`);
    res.end();
    return;
  }

  const headers = { "Content-Type": "application/json" };
  if (provider === "omniroute") {
    const key = String(req.headers["x-omniroute-key"] || "");
    if (!key) {
      res.write(`data: ${JSON.stringify({ error: "OmniRoute key required in this browser tab" })}\n\n`);
      res.end();
      return;
    }
    headers.Authorization = `Bearer ${key}`;
  }

  const abort = new AbortController();
  req.on("close", () => abort.abort());

  try {
    const upstream = await fetchStream(`${base.replace(/\/$/, "")}/v1/chat/completions`, {
      headers,
      body: JSON.stringify({ model, messages, stream: true }),
      signal: abort.signal,
    });
    if (!upstream.ok || !upstream.body) {
      res.write(`data: ${JSON.stringify({ error: `Upstream status ${upstream.status}` })}\n\n`);
      res.end();
      return;
    }
    for await (const chunk of upstream.body) {
      res.write(chunk);
    }
    res.end();
  } catch (error) {
    if (error.name !== "AbortError") {
      logLine("error", "chat stream failed", { provider, model });
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ error: "Chat stream failed" })}\n\n`);
        res.end();
      }
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}
