# Security and networking

The console is a private tool on one Mac Studio. Treat every browser request as untrusted, including requests that arrive through `tailscale serve`.

## Bind and exposure

- Default bind is `127.0.0.1`. Live mode stays on loopback so the console can trust identity headers added by `tailscale serve`.
- Refuse `0.0.0.0`, `::`, and any address that is not loopback or Tailscale.
- Intended remote access is `tailscale serve --https=8445` or another free HTTPS port on the tailnet only. Do not enable Funnel, public DNS, or a reverse proxy that faces the internet.
- Live mode requires an allowlisted Tailscale login. Demo mode may stay open on loopback only.
- Do not install a launch agent unless the owner asks for that as a separate step.

## Who may call

When the console sits behind `tailscale serve`, require an allowlisted `Tailscale-User-Login` header and reject requests that lack it. A tagged node may omit that header when the Studio itself opens the serve URL. An optional, off-by-default `auth.allowHostDevice` list may then accept the request only when the last `X-Forwarded-For` address is one of the Studio's own Tailscale IPs and `Host` is the configured `.ts.net` name. Never allow another device without a login. Validate `Host` against the configured allowlist. Validate `Origin` on state-changing requests. Use a CSRF token for those requests. Do not add permissive CORS.

## Secrets and logs

API keys stay on the server or in the browser tab that typed them. A chat key entered for an optional gateway is sent only for that request, never written to disk, and never logged. Redact authorization headers and key fields from any log line. Do not put secrets in query strings, local storage committed to the repo, or example config.

## Commands and side effects

The browser may name an allowlisted action id. It may not supply a binary, a launchd label, a model path, or a shell string. Management actions stay disabled until local config turns them on. Restarting a named launchd agent, or loading or unloading an LM Studio model through the `lms` CLI, needs explicit confirmation and an audit log line. Helper scripts stay read-only unless the owner approves a side effect.

## Upstreams

Probe and proxy only URLs from local config. Those URLs must themselves be loopback or Tailscale. Do not proxy or re-host Hermes. A local-only service can show status and a note; it does not get an Open link that would expose it through this console.

## Browser content

Serve scripts, styles, and fonts from this origin. No CDN. Sanitize markdown before it becomes HTML. Allow `http` and `https` links only. Set a content security policy that blocks inline script.
