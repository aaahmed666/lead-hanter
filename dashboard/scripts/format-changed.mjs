#!/usr/bin/env node
// Runs Prettier on the files a change touches, not the whole repo, so the code base moves to one format
// file by file instead of in one giant commit.
//
//   node scripts/format-changed.mjs                      check the staged files (pre-commit)
//   node scripts/format-changed.mjs --base origin/main   check the files changed since a branch (CI, PRs)
//   add --write to fix the files instead of checking them (then `git add` them again)
//
// `pnpm format` / `pnpm format:check` still cover the whole repo.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const WRITE = args.includes("--write");
const baseAt = args.indexOf("--base");
const BASE = baseAt >= 0 ? args[baseAt + 1] : undefined;

const FORMATTABLE = /\.(?:[cm]?[jt]sx?|json|css|scss|md|mdx|ya?ml|html)$/;
const PRETTIER = join(ROOT, "node_modules/prettier/bin/prettier.cjs");

function git(...argv) {
  return execFileSync("git", argv, { cwd: ROOT, encoding: "utf8" });
}

function changedFiles() {
  const out = BASE
    ? git("diff", "--name-only", "--diff-filter=ACMR", `${BASE}...HEAD`)
    : git("diff", "--cached", "--name-only", "--diff-filter=ACMR");
  return out.split("\n").filter((file) => file && FORMATTABLE.test(file) && existsSync(join(ROOT, file)));
}

if (!existsSync(PRETTIER)) {
  console.error("Prettier is not installed. Run the package manager's install first.");
  process.exit(1);
}

const files = changedFiles();
if (files.length === 0) {
  console.log("Prettier: no changed files to check.");
  process.exit(0);
}

try {
  // .prettierignore still applies to paths given on the command line.
  execFileSync(process.execPath, [PRETTIER, WRITE ? "--write" : "--check", "--ignore-unknown", ...files], {
    cwd: ROOT,
    stdio: "inherit",
  });
} catch {
  const again = ["node scripts/format-changed.mjs", BASE ? `--base ${BASE}` : "", "--write"].filter(Boolean);
  console.error(`\nFix with: ${again.join(" ")}${BASE ? "" : " && git add -u"}`);
  process.exit(1);
}
