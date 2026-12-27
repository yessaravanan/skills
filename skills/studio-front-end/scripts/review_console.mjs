#!/usr/bin/env node
/**
 * Read-only review of a Studio console tree.
 * Writes a report only when --out is set, and only inside the review folder.
 */
import { readdir, readFile, mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const DEFAULT_APP = path.join(ROOT, "apps/studio-console");
const REVIEW_DIR = path.join(ROOT, "apps/studio-console/review");

const TEXT_EXT = new Set([".js", ".mjs", ".css", ".html", ".json", ".md", ".svg"]);
const SKIP_DIRS = new Set(["node_modules", "review", ".git"]);

function parseArgs(argv) {
  const args = { app: DEFAULT_APP, out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--app") args.app = path.resolve(argv[++i] || "");
    else if (token === "--out") args.out = argv[++i] || "";
    else if (token === "--help") args.help = true;
    else throw new Error(`Unknown argument: ${token}`);
  }
  return args;
}

async function walk(dir, files = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, files);
    else files.push(full);
  }
  return files;
}

function findingsFor(file, text) {
  const hits = [];
  const rel = path.relative(ROOT, file);
  const rules = [
    [/0\.0\.0\.0/, "mentions 0.0.0.0"],
    [/tailscale\s+funnel/i, "mentions Tailscale Funnel"],
    [/cdn\.|unpkg\.com|jsdelivr|googleapis\.com|gstatic\.com/i, "possible third-party runtime host"],
    [/innerHTML\s*=\s*[^;]*markdown/i, "markdown assigned to innerHTML"],
  ];
  for (const [pattern, label] of rules) {
    if (pattern.test(text)) hits.push(`${rel}: ${label}`);
  }
  return hits;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Usage: node review_console.mjs [--app DIR] [--out REPORT.md]");
    return;
  }
  const info = await stat(args.app);
  if (!info.isDirectory()) throw new Error("App path is not a directory");

  const files = await walk(args.app);
  const findings = [];
  for (const file of files) {
    if (!TEXT_EXT.has(path.extname(file))) continue;
    const text = await readFile(file, "utf8");
    findings.push(...findingsFor(file, text));
  }

  const report = [
    "# Studio console review",
    "",
    `Scanned ${files.length} files under ${path.relative(ROOT, args.app) || "."}.`,
    findings.length ? `Found ${findings.length} note(s):` : "No bind, CDN, or Funnel notes.",
    ...findings.map((line) => `- ${line}`),
    "",
    "This script does not change the app, start a server, or run management actions.",
    "",
  ].join("\n");

  process.stdout.write(report);

  if (args.out) {
    const dest = path.resolve(REVIEW_DIR, path.basename(args.out));
    if (!dest.startsWith(REVIEW_DIR + path.sep) && dest !== REVIEW_DIR) {
      throw new Error("Report must stay inside the review folder");
    }
    await mkdir(REVIEW_DIR, { recursive: true });
    await writeFile(dest, report, { flag: "wx" });
    console.error(`Wrote ${path.relative(ROOT, dest)}`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
