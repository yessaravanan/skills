import test from "node:test";
import assert from "node:assert/strict";
import { renderMarkdown } from "../lib/markdown.js";

test("script tags are escaped", () => {
  const html = renderMarkdown("<script>alert(1)</script>");
  assert.equal(html.includes("<script>"), false);
  assert.match(html, /&lt;script&gt;/);
});

test("javascript links are dropped", () => {
  const html = renderMarkdown("[click](javascript:alert(1))");
  assert.equal(html.includes("javascript:"), false);
  assert.equal(html.includes("<a "), false);
});

test("safe links and emphasis survive", () => {
  const html = renderMarkdown("See [docs](https://example.com) and **bold**");
  assert.match(html, /href="https:\/\/example.com\/"/);
  assert.match(html, /<strong>bold<\/strong>/);
});

test("quotes in link text cannot break attributes", () => {
  const html = renderMarkdown('[x" onclick="alert(1)](https://example.com)');
  assert.equal(html.includes('" onclick'), false);
  assert.match(html, /href="https:\/\/example.com\/"/);
});
