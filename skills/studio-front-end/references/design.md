# Design

The console should feel like a quiet instrument panel: dense enough to scan, calm enough to leave open. Use original shapes, gradients, and SVG. Do not ship photographs of Apple hardware or third-party logos.

## Surfaces

| Role | Treatment | Check |
| --- | --- | --- |
| Backdrop | Full-window wash with one broad light sweep and a few soft colour fields. | Two neighbouring cards pick up different local colour. |
| Status tile | Translucent fill, continuous corners, a thin edge, and a compact caption. | The number stays sharp while the fill follows the backdrop. |
| Chart panel | Steadier, less transparent fill behind axes and labels. | A line remains readable over the brightest part of the backdrop. |
| Detail sheet | Quiet panel that keeps the selected object's name in view. | Closing returns attention to the card that opened it. |
| Chat canvas | Stable reading surface. Controls may float; the transcript does not. | Streaming text does not shift the composer. |

Apply translucency after padding and corner radius are final. If `prefers-reduced-transparency` or `prefers-contrast: more` is set, switch to opaque fills, stronger borders, and a quieter backdrop.

## Type and density

Use the platform UI font stack. Prefer a large tabular figure for live metrics and a smaller caption for units and age. On a phone, lead with the four readings that change a decision: CPU, memory pressure, thermal state, and loaded models. On a wide window, keep those readings visible while charts and lists share the remaining space.

Aim for 44-pixel targets. Pair every colour status with a word. At large text sizes, let captions wrap and keep charts from overflowing the viewport.

## Charts

Draw history on canvas or SVG owned by the page. No chart CDN. Show the current value, the time span, and a pointer or keyboard cursor that reads the nearest sample. Empty history is a labelled empty state, not a flat zero line pretending to be data.

## Artwork

A small original mark and a generated backdrop are enough. Keep the mark readable at favicon size. Demo mode must show a persistent "Sample data" label so a preview cannot be mistaken for the live Studio.

## Light and dark

Support both colour schemes from the same layout. Do not invert a screenshot to fake the other mode. Check contrast of captions on glass in both modes before calling the visual work done.
