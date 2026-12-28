import test from "node:test";
import assert from "node:assert/strict";
import { architectureLabel, decorateModel, labelArchitecture, modelFamily } from "../lib/models.js";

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
  assert.equal(model.family, null);
});

test("model family matching is case-insensitive and accepts publisher prefixes", () => {
  assert.equal(modelFamily("google/gemma-4-26b-a4b"), "gemma");
  assert.equal(modelFamily("GEMMA-4-E2B"), "gemma");
  assert.equal(modelFamily("", "Gemma 4 26B"), "gemma");
  assert.equal(modelFamily("gpt-oss-20b"), "gpt-oss");
  assert.equal(modelFamily("openai/GPT-OSS-20B"), "gpt-oss");
  assert.equal(modelFamily("gpt_oss_local"), "gpt-oss");
  assert.equal(modelFamily("qwen/qwen3.5-9b"), "qwen");
  assert.equal(modelFamily("Qwen3 30B A3B"), "qwen");
  assert.equal(modelFamily("nvidia/nemotron-labs-cascade-3-30b-a3b"), "nemotron");
  assert.equal(modelFamily("mistralai/Mistral-Large"), "mistral");
  assert.equal(modelFamily("mixtral-8x7b"), "mistral");
  assert.equal(modelFamily("inkling-coder"), "inkling");
  assert.equal(modelFamily("studio-experimental-local"), null);
  assert.equal(modelFamily("llama-3.1-8b-instruct"), null);
  assert.equal(decorateModel({ id: "google/gemma-4-e4b" }, "lmstudio", {}).family, "gemma");
});
