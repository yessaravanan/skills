# Studio Console

Private web console for a Mac Studio local-AI server. It shows hardware health, local models, AI service status, and streaming chat. The process binds to loopback by default and is meant to sit behind `tailscale serve` on the tailnet only.

This app has no runtime dependencies and no build step. Node 22 or later is enough. The Mac does not need Xcode.

## Preview with sample data

On any machine with Node:

```bash
cd apps/studio-console
node server.js --demo
```

Open [http://127.0.0.1:8792](http://127.0.0.1:8792). The header shows **Sample data**. Demo mode does not call LM Studio, `lms`, or launchd. The console uses a warm clay visual style with local artwork, and light mode is the default until a theme is chosen.

## Run on the Mac Studio

1. Copy the example config and edit the local file. Do not commit `config.local.json`.

```bash
cd apps/studio-console
cp config.example.json config.local.json
```

2. Set `allowedHosts` to `127.0.0.1:8792`, `localhost:8792`, and the Studio's MagicDNS name if you will use `tailscale serve`.
3. Point `lmStudio.baseUrl`, LiteRT-LM, and service probe URLs at the ports those tools actually use. Probe URLs must stay on loopback or a Tailscale address. If a local service returns 421 unless the Host header is its tailnet name, set optional `probeHost` to a placeholder such as `studio.example.ts.net:8788`. The probe still connects to the loopback or Tailscale `probeUrl`; only the Host header changes. Browser Open links may also use the Studio `.ts.net` name. Loopback Open links are offered only when the console itself is opened on the Mac.
4. Leave `actions.enabled` false until you are ready to allow a named launchd restart or an `lms` load/unload.
5. Start the server:

```bash
node server.js
```

Live collectors use built-in macOS tools (`vm_stat`, `sysctl`, `df`, `netstat`, `ioreg`, `pmset`, `ps`). If Studio Monitor is already running, set `studioMonitor.enabled` to true and the console will prefer `GET /api/stats` and `GET /api/history`.

## Put it behind tailscale serve

Keep the Node process on `127.0.0.1:8792`. Then, on the Studio, publish it on an unused HTTPS port. Ports 443, 8443, and 8444 are often already taken:

```bash
tailscale serve --bg --https=8445 8792
```

In `config.local.json`:

- replace `auth.allowedLogins` with the real Tailscale login names that may open the console
- add the MagicDNS host to `allowedHosts`
- leave `auth.allowHostDevice` as `[]` unless you need to open the console on the Studio itself

Live mode refuses to start until that allowlist is real. The console trusts `Tailscale-User-Login` only while bound to loopback, which is how `tailscale serve` reaches it.

A tagged Tailscale node does not send `Tailscale-User-Login` when someone opens a `tailscale serve` app from the Studio itself. That request then gets a 403 page. To allow only the Studio, set `auth.allowHostDevice` to the Studio's own Tailscale IPs, for example `["100.64.0.10"]`. The console then accepts a request with no login header only when the last `X-Forwarded-For` address added by `tailscale serve` is one of those IPs and `Host` is the configured `.ts.net` name. Other devices still need an allowlisted login. Keep this setting off unless you need it.

`tailscale serve` stays on the tailnet. Do not enable Funnel, and do not bind this app to `0.0.0.0` or `::`.

## Start at login

The console does not install itself. To keep it running after login, copy `deploy/local.studio-console.plist.example` to `~/Library/LaunchAgents/local.studio-console.plist` and replace the placeholders:

- `/opt/homebrew/bin/node` if Node lives somewhere else
- `/absolute/path/to/apps/studio-console/server.js`
- `/absolute/path/to/apps/studio-console` for `WorkingDirectory`
- `/absolute/path/to/studio-console.log` for stdout and stderr

The template sets `RunAtLoad` and `KeepAlive`, waits 30 seconds between restarts, and uses umask 63. Then load it:

```bash
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/local.studio-console.plist
```

Stop it with `launchctl bootout gui/$(id -u)/local.studio-console`. Keep `config.local.json` in the working directory. Do not put Tailscale logins or other private values in the plist.

## Chat keys

LM Studio and LiteRT-LM are called from the server on the local machine. OmniRoute is optional. If you enable it, type the key in the browser tab. The key is sent only with that chat request and is not stored or logged by the server.

## Tests

```bash
cd apps/studio-console
npm test
```

## Limits

- GPU utilization depends on `ioreg` fields that vary by macOS release. If the field is missing, the UI shows Unknown.
- This Linux preview environment cannot collect Apple Silicon GPU or thermal data; use demo mode here.
- Management actions are allowlisted and off by default. The browser cannot supply a command.
- Hermes can be probed as a local-only service. This console does not proxy or expose it.
