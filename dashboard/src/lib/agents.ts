import { kindOf } from "./leads";
import type { Lead, QueryStats, SearchAgent } from "@/types";

/** The platform of a phrase, from its `site:`. */
const platformOf = (query: string) => /site:(?:[\w-]+\.)*([\w-]+)\.(?:com|me|net|gg)/.exec(query)?.[1];
const DOMAIN_NAMES: Record<string, string> = { t: "telegram", twitter: "x" };

/** Each platform has its own agent. The names and their order come from `search_agents` in ../config.yaml. */
export function agentsOf(settings: unknown, stats: QueryStats[], leads: Lead[]): SearchAgent[] {
  if (typeof settings !== "object" || settings === null) return [];
  return Object.entries(settings as Record<string, { every_hours?: unknown } | null>).map(
    ([platform, options]) => {
      const own = stats.filter(({ query }) => {
        const name = platformOf(query) ?? "";
        return (DOMAIN_NAMES[name] ?? name) === platform;
      });
      const runs = own.flatMap(({ last_run }) => (last_run ? [last_run.run_at] : []));
      const found = leads.filter((lead) => lead.platform === platform);
      return {
        platform,
        every_hours: Number(options?.every_hours) || 1,
        phrases: own.length,
        last_run_at: runs.sort().at(-1) ?? null,
        saved: found.length,
        requests: found.filter((lead) => kindOf(lead) === "request").length,
      };
    },
  );
}
