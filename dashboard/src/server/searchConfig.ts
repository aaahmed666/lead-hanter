import { createHash } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { isScalar, isSeq, parseDocument, type Document } from "yaml";
import { LIMITS } from "@/lib/constants";
import { checkPhrase } from "@/lib/phrases";
import { PHRASE_LISTS, type PhraseList, type SearchConfig } from "@/types";
import { ApiError } from "./http";
import { coverageOf } from "@/lib/coverage";
import { answeredQueries, queryStats } from "./leadsRepo";
import { configPath } from "./paths";

const versionOf = (source: string) => createHash("sha256").update(source).digest("hex").slice(0, 16);

function load() {
  const source = readFileSync(configPath(), "utf8");
  const doc = parseDocument(source);
  if (doc.errors.length) throw new ApiError(500, "config_invalid");
  return { source, doc };
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

function toSearchConfig(source: string, doc: Document): SearchConfig {
  const data = doc.toJS() as Record<string, unknown>;
  const scoring = (data.scoring ?? {}) as Record<string, unknown>;
  const search_queries = strings(data.search_queries);
  return {
    version: versionOf(source),
    search_queries,
    keywords: strings(data.keywords),
    exclude_keywords: strings(data.exclude_keywords),
    coverage_topics: strings(data.coverage_topics),
    club_keywords: strings(data.club_keywords),
    universities: strings(data.universities),
    signals: ["project", "help", "urgency"].flatMap((key) => strings(scoring[key])),
    stats: queryStats(search_queries),
    coverage: coverageOf(
      {
        groups: Array.isArray(data.platform_groups) ? data.platform_groups.map(strings) : [],
        topics: strings(data.coverage_topics),
        universities: strings(data.universities),
        perRun: Number(data.coverage_queries_per_run) || 0,
      },
      answeredQueries(),
    ),
  };
}

export function readSearchConfig(): SearchConfig {
  const { source, doc } = load();
  return toSearchConfig(source, doc);
}

export interface ConfigChange {
  version: string;
  list: PhraseList;
  phrases: string[];
}

export function parseChange(body: Record<string, unknown>): ConfigChange {
  const { version, list, phrases } = body;
  const key = PHRASE_LISTS.find((name) => name === list);
  if (typeof version !== "string" || !key || !Array.isArray(phrases) || phrases.length > LIMITS.PHRASES)
    throw new ApiError(422, "invalid_body");
  const clean: string[] = [];
  for (const phrase of phrases) {
    if (typeof phrase !== "string" || checkPhrase(phrase, clean)) throw new ApiError(422, "invalid_phrase");
    clean.push(phrase.trim());
  }
  // The tool cannot search, or judge relevance, without these two. The other lists are optional.
  if (!clean.length && (key === "search_queries" || key === "keywords"))
    throw new ApiError(422, "list_empty");
  return { version, list: key, phrases: clean };
}

/** Rewrites one list and keeps every other value and comment (only the spaces before a comment may change). */
export function saveSearchConfig({ version, list, phrases }: ConfigChange): SearchConfig {
  const { source, doc } = load();
  if (versionOf(source) !== version) throw new ApiError(409, "config_changed");
  const seq = doc.get(list);
  if (isSeq(seq)) {
    const existing = new Map(seq.items.map((item) => [isScalar(item) ? String(item.value) : "", item]));
    seq.items = phrases.map((phrase) => existing.get(phrase) ?? doc.createNode(phrase));
  } else {
    doc.set(list, phrases);
  }
  const next = doc.toString({
    lineWidth: 0,
    flowCollectionPadding: false,
    defaultStringType: "QUOTE_DOUBLE",
    defaultKeyType: "PLAIN",
  });
  const temporary = `${configPath()}.tmp`;
  writeFileSync(temporary, next);
  renameSync(temporary, configPath());
  return toSearchConfig(next, doc);
}
