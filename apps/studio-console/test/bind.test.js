import test from "node:test";
import assert from "node:assert/strict";
import { assertSafeBind, assertSafeUpstream } from "../lib/bind.js";

test("loopback and Tailscale binds are accepted", () => {
  assert.equal(assertSafeBind("127.0.0.1"), "127.0.0.1");
  assert.equal(assertSafeBind("100.64.1.20"), "100.64.1.20");
});

test("wildcard and public binds are refused", () => {
  assert.throws(() => assertSafeBind("0.0.0.0"), /wildcard|public/i);
  assert.throws(() => assertSafeBind("::"), /wildcard|public/i);
  assert.throws(() => assertSafeBind("8.8.8.8"), /loopback or/);
});

test("upstreams must stay on loopback or Tailscale", () => {
  assert.equal(assertSafeUpstream("http://127.0.0.1:1234/v1").hostname, "127.0.0.1");
  assert.throws(() => assertSafeUpstream("https://example.com"), /loopback or Tailscale/);
});
