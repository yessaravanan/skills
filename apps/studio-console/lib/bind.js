import net from "node:net";

const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);

export function isLoopback(host) {
  return LOOPBACK.has(String(host || "").toLowerCase());
}

export function isTailscaleAddress(host) {
  const value = String(host || "").toLowerCase();
  if (net.isIP(value) === 4) {
    const parts = value.split(".").map(Number);
    return parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
  }
  if (net.isIP(value) === 6) {
    return value.startsWith("fd7a:115c:a1e0:");
  }
  return false;
}

export function isTsNetHost(host) {
  const value = String(host || "").toLowerCase().replace(/\.$/, "");
  return value === "ts.net" ? false : value.endsWith(".ts.net");
}

export function assertSafeBind(host) {
  const value = String(host || "").trim();
  if (!value) throw new Error("Bind address is required");
  if (value === "0.0.0.0" || value === "::" || value === "[::]" || value === "*") {
    throw new Error("Refusing to bind a public or wildcard address");
  }
  if (isLoopback(value) || isTailscaleAddress(value)) return value;
  throw new Error("Bind address must be loopback or this machine's Tailscale address");
}

export function assertSafeUpstream(urlString) {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    throw new Error("Upstream URL is invalid");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Upstream URL must be http or https");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isLoopback(host) || isTailscaleAddress(host)) return url;
  throw new Error("Upstream URL must stay on loopback or Tailscale");
}

export function assertSafeOpenUrl(urlString) {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    throw new Error("Open URL is invalid");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Open URL must be http or https");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isLoopback(host) || isTailscaleAddress(host) || isTsNetHost(host)) return url;
  throw new Error("Open URL must stay on loopback, Tailscale, or a .ts.net name");
}

export function isLoopbackUrl(urlString) {
  try {
    const host = new URL(urlString).hostname.replace(/^\[|\]$/g, "");
    return isLoopback(host);
  } catch {
    return false;
  }
}
