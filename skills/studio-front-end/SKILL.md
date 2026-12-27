---
name: studio-front-end
description: Design, build, and verify a private web console for a personal Mac Studio local-AI server. Use for health dashboards, local model lists, AI service status, and streaming chat that must work on iPhone, Pixel, iPad, and desktop browsers. Keep public hosting, Tailscale Funnel, SwiftUI, and unrelated product work outside this skill.
---

# Studio Front End

This skill is for a private control surface that sits on one Mac Studio and is opened from the owner's own devices. The strongest evidence is the same screen at rest, under live data, after a tap or keypress, and back where the person started.

## Start with the job

Find out what the owner needs to see in the first glance, which action they take most often, and which state must survive a lock, a rotation, or a dropped tailnet hop. Read the current console, its bind address, and its local config before changing layout or collectors. Keep secrets, hostnames, and machine paths out of committed files.

For a visual change, keep collectors and security rules stable. For a collector or security change, keep the approved layout stable. For a new flow, own the path from first paint through empty, stale, error, and recovered states.

## Build against real constraints

1. **Look at the target devices.** Check a phone-width portrait view, a tablet split, and a wide desktop window. The Mac that serves the console may have only Command Line Tools, so ship plain HTML, CSS, and JavaScript with a Node server and no Xcode, SwiftUI, or bundler requirement.
2. **Give glass a substrate.** Place an original backdrop with more than one colour field behind translucent panels so neighbouring surfaces pick up different local colour. Keep type and charts sharp. Provide an opaque fallback when the browser asks for reduced transparency or more contrast.
3. **Let the selected object lead.** A model, disk, metric, or service the person taps should open its detail and return to the same card. Preserve chat provider and model across refresh. Honour reduced motion. Never animate a privacy cover away slowly.

Example: opening Memory shows app, wired, compressed, and cached figures, then Close returns to the Memory card. Changing Chat from LM Studio to LiteRT-LM keeps that provider after the next poll.
4. **Label every local model.** Show MoE, Dense, or Unknown. Unknown is the honest fallback when the map and the name heuristics cannot decide.
5. **Prove the result.** A successful compile or a still screenshot is not enough for motion, live charts, or a destructive action. Record what was checked on the target browser, and name any gap.

## Domain the console must cover

- Hardware health: CPU, GPU, unified memory, swap, disks including an external SSD, network, and thermal state, with history the person can inspect.
- Local models from LM Studio and any configured OpenAI-compatible server, each labelled MoE, Dense, or Unknown.
- A configurable list of AI services with a status probe, an Open link when one is safe, and a local-only note when the service must not be proxied.
- Streaming chat with a model picker, a stop control, a new-chat control, and markdown that cannot execute script.

## Security the skill enforces

Read [security and networking](references/security.md) before binding a port or adding an action.

- Bind only to loopback or the machine's Tailscale address. Refuse `0.0.0.0` and `::`.
- Do not publish the console, enable Tailscale Funnel, or add a public hostname.
- Keep secrets on the server or in the browser tab. Never log them.
- Do not execute commands supplied by the browser. Allowlisted management actions stay off until local config enables them, and each one needs confirmation.
- Ship no CDN, webfont host, or third-party runtime dependency.

## Choose the smallest useful reference

| Need | Resource |
| --- | --- |
| Surfaces, type, charts, and original artwork | [Design](references/design.md) |
| Layout, input, motion, and return paths | [Interaction and motion](references/interaction.md) |
| Bind address, tailnet access, secrets, and actions | [Security and networking](references/security.md) |
| Checks, demo evidence, and release notes | [Verification](references/verification.md) |

If a helper script is added, keep it read-only by default, write only into a designated review folder, pass argument lists with timeouts, and require explicit approval for any side effect.

Report the user-visible change, how to open it, what was verified, and what is still sample data or untested on a real device.
