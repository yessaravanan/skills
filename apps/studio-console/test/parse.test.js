import test from "node:test";
import assert from "node:assert/strict";
import { coreBusyDelta, memoryUsedBytes, parseDf, parseNetstat, parseVmStat, pickDisks, pressureLabel } from "../lib/parse.js";
import { normalizeStats, normalizeTs, roundNumber } from "../lib/units.js";
import { assertSafeOpenUrl } from "../lib/bind.js";
import { parseCookies } from "../lib/security.js";
import { decorateModel, labelArchitecture } from "../lib/models.js";
import { normalizeThermal } from "../lib/metrics.js";

test("missing readings stay null instead of becoming zero", () => {
  assert.equal(roundNumber(null), null);
  assert.equal(roundNumber(undefined), null);
  const stats = normalizeStats({ ts: Date.now(), gpu: { util: null, in_use_mb: null } });
  assert.equal(stats.gpu.util, null);
});

test("unix seconds become milliseconds", () => {
  assert.equal(normalizeTs(1_700_000_000), 1_700_000_000_000);
  const stats = normalizeStats({ ts: 1_700_000_000, cpu: { busy: 12.3456 }, mem: { used_pct: 61.234 } });
  assert.equal(stats.cpu.busy, 12.3);
  assert.equal(new Date(stats.ts).getUTCFullYear() > 2020, true);
});

test("Activity Monitor style memory ignores file cache", () => {
  const parsed = parseVmStat(`Mach Virtual Memory Statistics: (page size of 16384 bytes)\nAnonymous pages: 100\nPages purgeable: 10\nPages wired down: 20\nPages occupied by compressor: 5\nFile-backed pages: 400\n`);
  assert.equal(parsed.pageSize, 16384);
  assert.equal(memoryUsedBytes(parsed), (90 + 20 + 5) * 16384);
});

test("pressure levels map to labels", () => {
  assert.equal(pressureLabel(1), "normal");
  assert.equal(pressureLabel(2), "warn");
  assert.equal(pressureLabel(4), "critical");
});

test("netstat counts Link rows even when the address column is missing", () => {
  const text = `Name Mtu Network Address Ipkts Ierrs Ibytes Opkts Oerrs Obytes Coll
en0 1500 <Link#4> 10 0 1000 20 0 2000 0
en0 1500 192.168.1 192.168.1.4 10 - 1000 20 - 2000 -
utun0 1380 <Link#8> 1 0 50 1 0 60 0
`;
  assert.deepEqual(parseNetstat(text), { inBytes: 1050, outBytes: 2060 });
});

test("internal disk uses the Data volume rather than the sealed root", () => {
  const rows = parseDf(`Filesystem 1024-blocks Used Available Capacity Mounted on
/dev/disk3s1s1 1000 100 900 10% /
/dev/disk3s5 100000 40000 60000 40% /System/Volumes/Data
/dev/disk5s1 200000 50000 150000 25% /Volumes/WorkSSD
`);
  const disks = pickDisks(rows);
  assert.equal(disks[0].mount, "/System/Volumes/Data");
  assert.equal(disks[0].used_gb > 0, true);
  assert.equal(disks[1].name, "WorkSSD");
});

test("per-core CPU uses deltas", () => {
  const first = [{ idle: 10, total: 20 }];
  const second = [{ idle: 15, total: 40 }];
  assert.deepEqual(coreBusyDelta(first, second), [75]);
});

test("open URLs may use .ts.net names", () => {
  assert.equal(assertSafeOpenUrl("https://studio.example.ts.net:8445").hostname, "studio.example.ts.net");
});

test("malformed cookies do not throw", () => {
  assert.equal(parseCookies("studio_csrf=%E0%A4%A").studio_csrf, "");
});

test("Studio Monitor thermal notes become a short clean line", () => {
  const quiet = normalizeThermal({
    state: "Nominal",
    detail: "Note: No thermal warning level has been recordedNote: No performance warning level has been recordedNote: No CPU power status has been recorded",
  });
  assert.equal(quiet.detail, "No thermal warning recorded");
  const raw = normalizeThermal('{"state":"Nominal","detail":"Note: No thermal warning level has been recordedNote: No performance warning level has been recordedNote: No CPU power status has been recorded"}');
  assert.equal(raw.detail, "No thermal warning recorded");
  const warned = normalizeThermal({
    state: "Serious",
    detail: "Note: Thermal warning level has been recordedNote: No performance warning level has been recordedNote: CPU power status has been recorded",
  });
  assert.equal(warned.detail, "Thermal warning level has been recorded · CPU power status has been recorded");
});

test("default map labels the Studio models and unknown gemma stays Unknown", () => {
  assert.equal(labelArchitecture({ id: "gpt-oss-20b" }), "moe");
  assert.equal(labelArchitecture({ id: "gemma-4-26b-a4b" }), "moe");
  assert.equal(labelArchitecture({ id: "gemma-4-e2b" }), "dense");
  assert.equal(labelArchitecture({ id: "qwen3.5-9b" }), "dense");
  assert.equal(labelArchitecture({ id: "gemma-experimental" }), "unknown");
  assert.equal(decorateModel({ id: "qwen3.5-9b" }, "litert", {}, { listedAsLoaded: true }).state, "loaded");
});
