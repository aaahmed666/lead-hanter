#!/usr/bin/env node
// Keeps files small enough to read: components and views split at 300 lines, other modules at 250.
// Files already over the limit are listed in scripts/file-size-baseline.json and may not grow.
// Run with --update after shrinking one of them, to lower its entry. --init records today's large files (first install only).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const SRC = join(ROOT, "src");
const BASELINE = join(ROOT, "scripts/file-size-baseline.json");
const LIMITS = { tsx: 300, ts: 250 };
const SKIP = /\.(test|spec|stories)\.tsx?$|\.d\.ts$/;

function walk(dir, out = []) {
  if (!existsSync(dir)) return out; // a project without src/ has nothing to check
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== "__tests__" && name !== "node_modules") walk(full, out);
    } else if (/\.tsx?$/.test(name) && !SKIP.test(name)) {
      out.push(full);
    }
  }
  return out;
}

const INIT = process.argv.includes("--init");
const baseline = INIT ? {} : JSON.parse(readFileSync(BASELINE, "utf8"));
const over = {};
const failures = [];
for (const file of walk(SRC)) {
  const rel = relative(ROOT, file);
  const lines = readFileSync(file, "utf8").split("\n").length;
  const limit = LIMITS[file.endsWith(".tsx") ? "tsx" : "ts"];
  if (lines <= limit) continue;
  over[rel] = lines;
  const allowed = baseline[rel];
  if (allowed === undefined) failures.push(`${rel}: ${lines} lines (limit ${limit}). Split it.`);
  else if (lines > allowed)
    failures.push(`${rel}: ${lines} lines, was ${allowed}. It may not grow; split it.`);
}

if (INIT) {
  writeFileSync(BASELINE, JSON.stringify(over, null, 2) + "\n");
  console.log(`Baseline written: ${Object.keys(over).length} file(s) over the limit may not grow.`);
  process.exit(0);
}

if (process.argv.includes("--update")) {
  // Only ever lowers or removes entries; a new large file still fails above.
  const next = Object.fromEntries(
    Object.entries(baseline)
      .filter(([rel]) => over[rel] !== undefined)
      .map(([rel, n]) => [rel, Math.min(n, over[rel])]),
  );
  writeFileSync(BASELINE, JSON.stringify(next, null, 2) + "\n");
}

if (failures.length > 0) {
  console.error(`File size check failed:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`File size check passed (${Object.keys(over).length} older files over the limit, none grew).`);
