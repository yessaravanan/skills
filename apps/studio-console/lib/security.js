import crypto from "node:crypto";
import { isLoopback, isTailscaleAddress, isTsNetHost } from "./bind.js";

const CSRF_COOKIE = "studio_csrf";

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const raw = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(raw);
    } catch {
      out[key] = "";
    }
  }
  return out;
}

export function newCsrfToken() {
  return crypto.randomBytes(24).toString("hex");
}

export function csrfCookie(token) {
  return `${CSRF_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict`;
}

export function readCsrfCookie(req) {
  return parseCookies(req.headers.cookie)[CSRF_COOKIE] || "";
}

export function requestHostname(req) {
  return String(req.headers.host || "")
    .toLowerCase()
    .replace(/:\d+$/, "")
    .replace(/^\[|\]$/g, "");
}

export function viewerIsLoopback(req) {
  return isLoopback(requestHostname(req));
}

export function hostAllowed(req, config) {
  const host = String(req.headers.host || "").toLowerCase();
  if (!host) return false;
  const hostname = requestHostname(req);
  if (hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1") return true;
  const allowed = (config.allowedHosts || []).map((item) => String(item).toLowerCase());
  if (allowed.includes(host)) return true;
  return allowed.includes(hostname);
}

export function originAllowed(req, config) {
  const origin = req.headers.origin;
  if (!origin) return false;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  const host = String(req.headers.host || "").toLowerCase();
  if (url.host.toLowerCase() === host) return true;
  return (config.allowedHosts || []).some((item) => {
    const allowed = String(item).toLowerCase();
    return url.host.toLowerCase() === allowed || url.hostname.toLowerCase() === allowed;
  });
}

export function tailscaleLogin(req, config) {
  if (!isLoopback(config.bind)) return "";
  return String(req.headers["tailscale-user-login"] || "").trim();
}

export function normalizeIp(value) {
  let ip = String(value || "").trim().toLowerCase();
  if (!ip) return "";
  if (ip.startsWith("[")) {
    const end = ip.indexOf("]");
    ip = end === -1 ? ip.slice(1) : ip.slice(1, end);
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip)) {
    ip = ip.replace(/:\d+$/, "");
  }
  if (ip.startsWith("::ffff:")) ip = ip.slice(7);
  return ip;
}

export function lastForwardedFor(req) {
  const raw = String(req.headers["x-forwarded-for"] || "");
  const parts = raw.split(",").map((item) => item.trim()).filter(Boolean);
  if (!parts.length) return "";
  return normalizeIp(parts[parts.length - 1]);
}

export function hostDeviceIps(config) {
  const value = config.auth?.allowHostDevice;
  if (!Array.isArray(value)) return [];
  return value.map((item) => normalizeIp(item)).filter(Boolean);
}

export function configuredTsNetHosts(config) {
  return (config.allowedHosts || [])
    .map((item) => String(item).toLowerCase().replace(/:\d+$/, "").replace(/^\[|\]$/g, ""))
    .filter((item) => isTsNetHost(item));
}

export function hostDeviceAllowed(req, config) {
  if (!isLoopback(config.bind)) return false;
  const allowedIps = hostDeviceIps(config);
  if (!allowedIps.length) return false;
  if (tailscaleLogin(req, config)) return false;
  const hostname = requestHostname(req);
  if (!isTsNetHost(hostname) || !configuredTsNetHosts(config).includes(hostname)) return false;
  const clientIp = lastForwardedFor(req);
  if (!clientIp || !isTailscaleAddress(clientIp)) return false;
  return allowedIps.includes(clientIp);
}

export function loginAllowed(req, config) {
  if (config.demo) return viewerIsLoopback(req);
  if (!config.auth?.requireTailscaleLogin) return false;
  const login = tailscaleLogin(req, config).toLowerCase();
  if (login) {
    return (config.auth.allowedLogins || []).some((item) => String(item).toLowerCase() === login);
  }
  return hostDeviceAllowed(req, config);
}

export function loginDeniedMessage() {
  return "Tailscale login required. Opening this console on the Studio itself through tailscale serve needs auth.allowHostDevice set to the Studio's own Tailscale IPs.";
}

export function loginDeniedPage() {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Studio Console</title>
  </head>
  <body>
    <h1>Tailscale login required</h1>
    <p>This console only accepts requests that include an allowlisted Tailscale login.</p>
    <p>The Mac Studio is a tagged Tailscale node, so opening the tailscale serve URL on the Studio itself does not send a Tailscale-User-Login header. To allow that host device, set <code>auth.allowHostDevice</code> in <code>config.local.json</code> to the Studio's own Tailscale IPs. Other devices still need a login.</p>
  </body>
</html>`;
}

export function isMutation(method) {
  return !["GET", "HEAD", "OPTIONS"].includes(method);
}

export function checkCsrf(req) {
  const cookie = readCsrfCookie(req);
  const header = String(req.headers["x-csrf-token"] || "");
  if (!cookie || !header) return false;
  const a = Buffer.from(cookie);
  const b = Buffer.from(header);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function securityHeaders() {
  return {
    "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Cache-Control": "no-store",
  };
}

export function applySecurityHeaders(res) {
  for (const [key, value] of Object.entries(securityHeaders())) {
    res.setHeader(key, value);
  }
}
