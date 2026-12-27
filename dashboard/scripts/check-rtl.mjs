#!/usr/bin/env node
// Logical classes only, and no raw colours outside globals.css.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PHYSICAL =
  /(?<![\w-])-?(?:ml|mr|pl|pr|left|right|border-l|border-r|rounded-l|rounded-r|text-left|text-right)(?:-[\w[\].%/]+)?(?=[\s"'`])/g;
const COLOUR = /#[0-9a-fA-F]{3,8}\b|\boklch\(|\brgba?\(/g;
const root = fileURLToPath(new URL("../src/", import.meta.url));
const problems = [];
for (const file of readdirSync(root, { recursive: true })) {
  if (!file.endsWith(".tsx") || file.includes(".test.")) continue;
  readFileSync(root + file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      const classes = [...line.matchAll(/["'`]([^"'`]*)["'`]/g)].map((m) => `${m[1]} `).join(" ");
      for (const hit of [...(classes.match(PHYSICAL) ?? []), ...(line.match(COLOUR) ?? [])])
        problems.push(`src/${file}:${i + 1} ${hit}`);
    });
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("rtl: logical classes and colour tokens only");
