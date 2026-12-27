import test from "node:test";
import assert from "node:assert/strict";
import { collectStats, startSampler, stopSampler, viewerIdleMs } from "../lib/metrics.js";

test("background sampling does not count as a viewer", async () => {
  const before = viewerIdleMs();
  await collectStats({ demo: true });
  startSampler({ demo: true });
  await new Promise((resolve) => setTimeout(resolve, 50));
  stopSampler();
  assert.equal(viewerIdleMs(), before);
  await collectStats({ demo: true }, { viewer: true });
  assert.equal(viewerIdleMs() < 1000, true);
});
