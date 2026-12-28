import http from "node:http";
import https from "node:https";
import { assertSafeUpstream } from "./bind.js";

export function normalizeProbeHost(value) {
  if (value == null || value === "") return "";
  const host = String(value);
  if (/[\r\n]/.test(host)) throw new Error("probeHost must not contain CR or LF");
  const trimmed = host.trim();
  if (!trimmed) return "";
  if (/[\0\s]/.test(trimmed) || trimmed.length > 253) throw new Error("probeHost is invalid");
  return trimmed;
}

export function probeFetch(urlString, { timeoutMs = 1800, probeHost = "" } = {}) {
  const url = assertSafeUpstream(urlString);
  const hostHeader = normalizeProbeHost(probeHost);
  const transport = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const request = transport.request(
      url,
      {
        method: "GET",
        headers: hostHeader ? { Host: hostHeader } : {},
        timeout: timeoutMs,
      },
      (response) => {
        response.resume();
        resolve({ status: response.statusCode || 0 });
      },
    );
    request.on("timeout", () => {
      request.destroy(new Error("Probe timed out"));
    });
    request.on("error", reject);
    request.end();
  });
}

function rejectRedirect(response) {
  if (response.status >= 300 && response.status < 400) {
    const error = new Error("Upstream redirect refused");
    error.status = 502;
    throw error;
  }
}

export async function fetchJson(urlString, { timeoutMs = 2500, headers = {}, allowRedirect = false } = {}) {
  const url = assertSafeUpstream(urlString);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { headers, signal: controller.signal, redirect: "manual" });
    if (!allowRedirect) rejectRedirect(response);
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { ok: response.ok, status: response.status, body, text };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchStream(urlString, { method = "POST", headers = {}, body, idleMs = 120000, signal } = {}) {
  const url = assertSafeUpstream(urlString);
  const controller = new AbortController();
  let timer = null;
  const bump = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), idleMs);
  };
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  bump();
  try {
    const response = await fetch(url, {
      method,
      headers,
      body,
      signal: controller.signal,
      redirect: "manual",
    });
    rejectRedirect(response);
    bump();
    return {
      response,
      bump,
      cleanup() {
        clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onAbort);
      },
    };
  } catch (error) {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onAbort);
    throw error;
  }
}
