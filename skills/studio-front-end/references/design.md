# Design

The console should feel like a quiet instrument panel over a landscape, not a flat admin theme. Use original shapes, gradients, and SVG. Do not ship photographs of hardware or third-party logos.

## Surfaces

| Role | Treatment | Check |
| --- | --- | --- |
| Backdrop | Full-window original scene with a warm light, a cool pool, and layered ridges. | Two neighbouring cards pick up different local colour. |
| Status tile | Translucent fill, continuous corners, a thin edge, and a compact caption. Tapping it opens the reading behind the number. | The number stays sharp while the fill follows the backdrop. |
| Chart panel | Steadier fill behind axes, a legend, and labels. | CPU and GPU lines can be told apart without colour alone if a legend is present. |
| Model or service card | Original glyph, name, state, and architecture or status. | The tapped card is the source of the detail view. |
| Detail sheet | Quiet panel that keeps the selected object's name in view. | Closing returns focus to the card that opened it. |
| Chat canvas | Stable reading surface. Controls may float; the transcript does not. | Streaming text does not shift the composer, and the phone nav does not cover Send. |

Apply translucency after padding and corner radius are final. If `prefers-reduced-transparency` or `prefers-contrast: more` is set, switch to opaque fills, stronger borders, and a quieter backdrop.

## Example

A Health screen on an 18-core, 64 GB Studio shows CPU, GPU, memory pressure, and swap first. Opening Memory reveals app, wired, compressed, and cached figures. The same card is still selected after the sheet closes.

## Type and density

Use the platform UI font stack. Prefer a large tabular figure for live metrics and a smaller caption for units and age. On a phone, keep the header to one compact row and leave room above the bottom bar. Aim for 44-pixel targets. Pair every colour status with a word.

## Charts

Draw history on canvas owned by the page. No chart CDN. Scale each series to its own range so a 9 GB swap file is not clipped by a 0–100 axis meant for percentages. Show a legend, a time span, and a keyboard cursor that steps through samples.

## Artwork

A small original mark, a generated backdrop, and simple per-object glyphs are enough. Demo mode must show a persistent "Sample data" label.

## Light and dark

Support both colour schemes from the same layout. Check contrast of captions on glass in both modes before calling the visual work done.
