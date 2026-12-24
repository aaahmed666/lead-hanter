#!/usr/bin/env node
// ar.json and en.json must hold the same keys (plural forms differ by language, so they are compared by base key).
import { readFileSync } from "node:fs";

const PLURAL = /_(zero|one|two|few|many|other)$/;
const load = (lang) =>
  JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), "utf8"));
const flatten = (node, prefix = "") =>
  Object.entries(node).flatMap(([key, value]) =>
    typeof value === "object" ? flatten(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value]],
  );
const vars = (text) => [...new Set(text.match(/\{\{\w+\}\}/g) ?? [])].sort().join();

const [ar, en] = ["ar", "en"].map((lang) => flatten(load(lang)));
const problems = [];
const bases = ([key]) => key.replace(PLURAL, "");
const [arKeys, enKeys] = [new Set(ar.map(bases)), new Set(en.map(bases))];
for (const key of enKeys) if (!arKeys.has(key)) problems.push(`ar.json is missing ${key}`);
for (const key of arKeys) if (!enKeys.has(key)) problems.push(`en.json is missing ${key}`);
for (const [key, text] of [...ar, ...en]) if (!text.trim()) problems.push(`empty: ${key}`);
const enText = new Map(en);
for (const [key, text] of ar)
  if (!PLURAL.test(key) && enText.has(key) && vars(text) !== vars(enText.get(key)))
    problems.push(`variables differ: ${key}`);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`i18n: ${arKeys.size} keys match`);
