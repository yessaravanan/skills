# Interaction and motion

Preserve the thing the person is inspecting while the window, keyboard, or data refresh changes around it.

## Layout

Use the current viewport, safe areas, and on-screen keyboard, not a device marketing name.

- Phone: one column, a compact header, and a bottom bar for Health, Models, Services, and Chat.
- Tablet: keep the same destinations; use the extra width for a list beside a detail pane when both fit.
- Desktop: a side rail and a main stage. Charts can sit two-up. Chat can keep the transcript and composer visible together.

Keep one selection model. A refresh must not clear the selected model, the chat draft, or the scroll position.

## Opening and return

The tapped card is the source of the detail view. The detail keeps the object's name, and dismiss returns to that card if it is still on screen. If a filter hid the card, dismiss to the list without inventing a fake origin. Provide a visible close control, Escape, and a browser back path where that does not fight the rest of the console.

## Motion

Use short local feedback on press. Let the detail sheet travel from the card when motion is allowed. Under `prefers-reduced-motion`, keep the same result with an immediate change or a brief opacity shift. Do not animate live metric digits as if they were slides. Do not delay a stop-generation control until an animation finishes.

## Input

Every action works with keyboard and pointer. Focus stays visible. The chat composer keeps the native caret, paste, and IME behaviour. Stop and New chat are reachable without opening a menu. A destructive or disruptive action opens a confirmation that names the target; dismissing the confirmation cancels the action.

## Live data

Show the age of the last successful sample. If a collector fails, keep the last good reading marked stale rather than flashing empty. Demo data stays labelled for the whole session.
