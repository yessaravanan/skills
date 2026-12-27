# Studio Front End

Build a private web console for a Mac Studio that serves local models. The console is meant to be opened from the owner's iPhone, Pixel, iPad, or desktop browser over the tailnet, not from the public internet.

[Agent instructions](SKILL.md)

## What this skill is for

Use it when the work is a local-AI control surface: hardware health, model inventory, service status, or chat against OpenAI-compatible endpoints on the same machine. It assumes a Node server, a browser UI, and Command Line Tools. It does not assume Xcode or SwiftUI.

## What good looks like

- The first screen answers whether the Studio is healthy and which models are loaded.
- Glass panels sit over an original backdrop, and the same panel stays readable in light mode, dark mode, and reduced transparency.
- Opening a model or service keeps that object identifiable, and closing returns to the card that was tapped.
- Every model shows MoE, Dense, or Unknown.
- The server refuses a public bind, keeps secrets out of logs, and will not run a command the browser invented.

## Try it

```text
Use studio-front-end to add a disk history chart to the Studio console.
Keep the server on loopback, label every model MoE, Dense, or Unknown,
and show me phone and desktop screenshots in light and dark mode.
```

## Boundaries

Do not copy another product's screenshots, sample apps, or runbooks into this skill. Use original prose, code, and SVG or CSS artwork. Put machine-specific values in a gitignored local config. Leave launch agents uninstalled unless the owner asks for that step separately.
