import test from "node:test";
import assert from "node:assert/strict";
import { architectureLabel, decorateModel, labelArchitecture } from "../lib/models.js";

test("configurable map wins over heuristics", () => {
  assert.equal(labelArchitecture({ id: "custom-one" }, { "custom-one": "dense" }), "dense");
});

test("gpt-oss and A3B names are MoE", () => {
  assert.equal(labelArchitecture({ id: "gpt-oss-20b" }), "moe");
  assert.equal(labelArchitecture({ name: "Qwen3 30B A3B" }), "moe");
});

test("known dense families are labelled Dense", () => {
  assert.equal(labelArchitecture({ id: "llama-3.1-8b-instruct" }), "dense");
});

test("unclassified models stay Unknown", () => {
  assert.equal(labelArchitecture({ id: "studio-experimental-local" }), "unknown");
  assert.equal(architectureLabel("unknown"), "Unknown");
});

test("decorateModel always exposes a visible architecture label", () => {
  const model = decorateModel({ id: "mystery", state: "loaded" }, "litert", {});
  assert.equal(model.architectureLabel, "Unknown");
  assert.equal(model.state, "loaded");
});
