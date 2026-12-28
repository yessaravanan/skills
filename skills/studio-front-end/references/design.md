# Design

The console should feel like a warm clay object tray: off-white ground, soft matte cards, gentle shadows, and bundled 3D clay artwork. Do not ship third-party logos, webfonts, or copied upstream media. Keep clay renders local.

## Surfaces

| Role | Treatment | Check |
| --- | --- | --- |
| Backdrop | Warm off-white field. Cards are matte, rounded, and lightly shadowed. | Neighbouring tiles can be tinted without losing contrast. |
| Hero reading | Health opens with the Mac Studio render and CPU, GPU, and memory bars. Each bar keeps a compact detail line: core count, GPU memory in use, and used/total memory with pressure. | The readings stay readable beside the render on phone and desktop. |
| Secondary reading | Swap, network, thermal, and uptime sit in a quieter strip. Uptime shows duration, not the current clock. | Opening a reading reveals the detail behind that number. |
| Chart panel | Smooth series, gradient fills, a legend, and a hover tooltip. CPU, GPU, memory, and swap use the same colours as their legend swatches and hero bars. | CPU and GPU remain identifiable from the legend, not colour alone. |
| Disk row | Name, free space, and a usage bar. | The bar width matches the reported percentage. |
| Model tile | Clay icon chosen from the model family when the id or name matches Gemma, GPT-OSS, Qwen, Nemotron, Mistral, or Inkling, otherwise the MoE, Dense, or Unknown icon. The tile also shows name, provider, context, quantization, loaded state, and the MoE, Dense, or Unknown badge. | Unloaded models say Not loaded. The same family icon appears in the loaded models list. |
| Service tile | Clay icon mapped by service id or name, status, and a visible Open control when a safe link exists. | Unknown services use the generic plug. Hermes has no Open link. |
| Detail sheet | Quiet panel on desktop; bottom sheet on a phone. | Closing returns focus to the card that opened it. |
| Chat canvas | Full-height transcript, compact provider and model controls, floating composer, icon send. | Stop appears only while a reply is generating. The phone tab bar does not cover Send. |

Keep cards matte and opaque. If `prefers-contrast: more` is set, use stronger borders and quieter tints.

## Type and density

Use the system UI stack: `-apple-system`, BlinkMacSystemFont, SF Pro, Segoe UI, Roboto. Keep a short scale: 11px captions, 15px body, 1.45rem titles, and large tabular figures for live readings. Aim for 40 to 44 pixel targets. Pair every colour status with a word.

## Icons

Use clay 3D icons for models, services, and disks. Keep simple line icons for navigation, theme, send, and Open. The phone tab bar and desktop rail use the same navigation icons.

## Charts

Draw history on canvas owned by the page. No chart CDN. Scale each series to its own range so a 9 GB swap file is not clipped by a 0–100 axis meant for percentages. Show a legend, a time span, a keyboard cursor, and a pointer tooltip.

## Artwork

Bundle the Mac Studio render and clay icons as local transparent images. Light mode is the default unless the person has chosen a theme. Demo mode must keep a persistent, quiet Sample data label.

## Light and dark

Support both colour schemes from the same layout. Check caption, badge, and status contrast on the clay cards in both modes before calling the visual work done.

## Motion

View changes and detail sheets may use a short fade or rise. Under `prefers-reduced-motion`, keep the same result with an immediate change.
