import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { LIMITS } from "@/lib/constants";
import { checkPhrase } from "@/lib/phrases";
import { PHRASE_LISTS, type PhraseList, type SearchConfig } from "@/types";
import { ApiError } from "./http";
import { agentsOf } from "@/lib/agents";
import { coverageOf } from "@/lib/coverage";
import { answeredQueries, listLeads, queryStats } from "./leadsRepo";
import { localSource, merge, parseLocal, parseSettings, strings, withList, writeLocal } from "./localConfig";
import { configPath } from "./paths";

/** config.yaml with the user's changes on top, and a version that moves when either file does. */
function load() {
  const source = readFileSync(configPath(), "utf8");
  const changes = localSource();
  const base = parseSettings(source);
  const local = parseLocal(changes);
  const version = createHash("sha256").update(source).update("\0").update(changes).digest("hex").slice(0, 16);
  return { version, base, local, data: merge(base, local) };
}

function toSearchConfig(version: string, data: Record<string, unknown>): SearchConfig {
  const scoring = (data.scoring ?? {}) as Record<string, unknown>;
  const search_queries = strings(data.search_queries);
  const stats = queryStats(search_queries);
  return {
    version,
    search_queries,
    keywords: strings(data.keywords),
    exclude_keywords: strings(data.exclude_keywords),
    coverage_topics: strings(data.coverage_topics),
    club_keywords: strings(data.club_keywords),
    universities: strings(data.universities),
    signals: ["project", "help", "urgency"].flatMap((key) => strings(scoring[key])),
    stats,
    agents: agentsOf(data.search_agents, stats, listLeads()),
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
  const { version, data } = load();
  return toSearchConfig(version, data);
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

/** Saves one list beside config.yaml, which stays as it came. */
export function saveSearchConfig({ version, list, phrases }: ConfigChange): SearchConfig {
  const { version: current, base, local } = load();
  if (current !== version) throw new ApiError(409, "config_changed");
  writeLocal(withList(base, local, list, phrases));
  return readSearchConfig();
}

/** Only a platform named in the settings may reach the search command. */
export function parseAgent({ agent }: Record<string, unknown>): string | undefined {
  if (agent === undefined) return undefined;
  const agents = load().data.search_agents;
  if (typeof agent !== "string" || typeof agents !== "object" || !agents || !Object.hasOwn(agents, agent))
    throw new ApiError(422, "invalid_body");
  return agent;
}
