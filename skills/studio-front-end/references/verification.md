# Verification

Check the risk that changed. A green unit test is one piece of evidence.

## Always

- Confirm the process refuses `0.0.0.0` and `::`.
- Confirm a state-changing request without a CSRF token or with a foreign Origin is rejected.
- Confirm model labels are MoE, Dense, or Unknown, including a name the heuristics cannot classify.
- Confirm markdown such as a script tag or a `javascript:` link cannot run.
- Confirm demo mode labels sample data on every main view.
- Confirm the chat provider and model stay selected across a refresh.
- Confirm Stop ends the upstream stream, and that a model load names that model in the confirmation.

## Visual and motion

Capture phone and desktop widths in light and dark mode. Open a model or service detail and dismiss it. Repeat with reduced motion and reduced transparency if the environment can emulate those settings. If only a still is available, say that motion was not checked.

## Live Mac checks

On the Studio, confirm CPU, memory, disk, and thermal readings move or at least refresh with a timestamp. If LM Studio or another local server is running, confirm its models appear with labels. If it is not running, confirm the empty or unreachable state is explicit.

## Actions

With actions disabled, confirm the UI cannot restart an agent or load a model. With actions enabled in a throwaway config, confirm the confirmation step, the allowlist rejection of an unknown id, and the audit log. Do not run a disruptive action against a production agent just to satisfy a checklist.

## Report

State the bind address, whether demo or live data was used, which browsers or viewports were checked, and any collector that returned Unknown on this machine.
