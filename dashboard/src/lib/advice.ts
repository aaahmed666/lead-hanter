import type { QueryStats } from "@/types";

export type Advice =
  | "untested"
  | "blocked"
  | "failed"
  | "no_results"
  | "mostly_ads"
  | "off_topic"
  | "rejected"
  | "good"
  | "review";

/** One plain verdict per search phrase, worst problem first. Your own ratings outrank the counts. */
export function adviseQuery({ last_run: run, leads, good, rejected }: QueryStats): Advice {
  if (good > 0 && good >= rejected) return "good";
  if (rejected > 0 && rejected === leads) return "rejected";
  if (!run) return leads > 0 ? "review" : "untested";
  if (run.status !== "ok") return run.status;
  if (run.found === 0) return "no_results";
  if (run.relevant === 0) return run.ads > 0 ? "mostly_ads" : "off_topic";
  return run.ads > run.relevant ? "mostly_ads" : "review";
}

export const NEEDS_ATTENTION: ReadonlySet<Advice> = new Set([
  "blocked",
  "failed",
  "no_results",
  "mostly_ads",
  "off_topic",
  "rejected",
]);
