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

function watchDisconnect(req, res, abort) {
  const stop = () => abort.abort();
  req.on("aborted", stop);
  res.on("close", stop);
  req.socket?.on("close", stop);
  return () => {
    req.off("aborted", stop);
    res.off("close", stop);
    req.socket?.off("close", stop);
  };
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

  const abort = new AbortController();
  const unwatch = watchDisconnect(req, res, abort);

  if (config.demo) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    });
    const prompt = String(messages.at(-1)?.content || "");
    for (const chunk of demoChatChunks(prompt)) {
      if (abort.signal.aborted) break;
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`);
      await new Promise((resolve) => setTimeout(resolve, 18));
    }
    if (!res.writableEnded) {
      res.write("data: [DONE]\n\n");
      res.end();
    }
    unwatch();
    return;
  }

  const base = providerBase(config, provider);
  if (!base) {
    const error = new Error("Unknown or disabled provider");
    error.status = 400;
    throw error;
  }

  const headers = { "Content-Type": "application/json" };
  if (provider === "omniroute") {
    const key = String(req.headers["x-omniroute-key"] || "");
    if (!key) {
      const error = new Error("OmniRoute key required in this browser tab");
      error.status = 400;
      throw error;
    }
    headers.Authorization = `Bearer ${key}`;
  }

  let cleanup = () => {};
  try {
    const streamed = await fetchStream(`${base.replace(/\/$/, "")}/v1/chat/completions`, {
      headers,
      body: JSON.stringify({ model, messages, stream: true }),
      signal: abort.signal,
    });
    cleanup = streamed.cleanup;
    const upstream = streamed.response;
    if (!upstream.ok || !upstream.body) {
      const error = new Error(`Upstream status ${upstream.status}`);
      error.status = 502;
      throw error;
    }
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    });
    for await (const chunk of upstream.body) {
      if (abort.signal.aborted) break;
      streamed.bump();
      res.write(chunk);
    }
    if (!res.writableEnded) res.end();
  } catch (error) {
    if (error.name !== "AbortError") {
      logLine("error", "chat stream failed", { provider, model });
      if (!res.headersSent) {
        res.writeHead(error.status || 502, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: error.message || "Chat stream failed" }));
      } else if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ error: "Chat stream failed" })}\n\n`);
        res.end();
      }
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    cleanup();
    unwatch();
  }
}
