# Design

The console should feel like a current first-party instrument: quiet chrome, luminous depth, and original artwork. Do not ship photographs of hardware, third-party logos, webfonts, or copied upstream media.

## Surfaces

| Role | Treatment | Check |
| --- | --- | --- |
| Backdrop | Full-window luminous field with more than one colour pool. Glass panels pick up different local colour. | Two neighbouring panels do not look like the same flat fill. |
| Hero reading | CPU, GPU, and memory lead with a large tabular figure, a gauge, and a sparkline. | The number stays sharp while the glass follows the backdrop. |
| Secondary reading | Swap, network, thermal, and uptime sit in a quieter strip. Uptime shows duration, not the current clock. | Opening a reading reveals the detail behind that number. |
| Chart panel | Smooth series, gradient fills, a legend, and a hover tooltip. | CPU and GPU remain identifiable from the legend, not colour alone. |
| Disk row | Name, free space, and a usage bar. | The bar width matches the reported percentage. |
| Model row | Icon, name, provider, context, quantization, loaded state, and MoE, Dense, or Unknown. | Unloaded models say Not loaded. |
| Service row | Status dot, name, and a visible Open control when a safe link exists. | Hermes has no Open link. Vague reachability slogans are omitted. |
| Detail sheet | Quiet panel on desktop; bottom sheet on a phone. | Closing returns focus to the card that opened it. |
| Chat canvas | Full-height transcript, compact provider and model controls, floating composer, icon send. | Stop appears only while a reply is generating. The phone tab bar does not cover Send. |

Apply translucency after padding and corner radius are final. If `prefers-reduced-transparency` or `prefers-contrast: more` is set, switch to opaque fills, stronger borders, and a quieter backdrop.

## Type and density

Use the system UI stack: `-apple-system`, BlinkMacSystemFont, SF Pro, Segoe UI, Roboto. Keep a short scale: 11px captions, 15px body, 1.45rem titles, and large tabular figures for live readings. Aim for 40 to 44 pixel targets. Pair every colour status with a word.

## Icons

Use one original inline SVG set for navigation, metrics, models, services, theme, send, and Open. Do not fall back to two-letter tiles. The phone tab bar and desktop rail use the same icons.

## Charts

Draw history on canvas owned by the page. No chart CDN. Scale each series to its own range so a 9 GB swap file is not clipped by a 0–100 axis meant for percentages. Show a legend, a time span, a keyboard cursor, and a pointer tooltip.

## Artwork

A small original mark, a luminous backdrop, and the shared icon set are enough. Demo mode must keep a persistent, quiet Sample data label.

## Light and dark

Support both colour schemes from the same layout. Check caption, badge, and status contrast on glass in both modes before calling the visual work done.

## Motion

View changes and detail sheets may use a short fade or rise. Under `prefers-reduced-motion`, keep the same result with an immediate change.
