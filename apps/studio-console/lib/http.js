import { assertSafeUpstream } from "./bind.js";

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
