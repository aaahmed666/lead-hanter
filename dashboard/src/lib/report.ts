import { STAGES, type Lead, type Report, type ReportPeriod, type ReportRow } from "@/types";
import type { StageDates } from "@/types/progress";
import { DAY_MS } from "./constants";
import { kindOf, stageOf } from "./leads";

export const REPORT_PERIODS: ReportPeriod[] = ["7", "30", "all"];

/** The group or community a post sits in, from its own link. */
export function groupOf(lead: Pick<Lead, "platform" | "url">): string | null {
  const path = URL.canParse(lead.url) ? new URL(lead.url).pathname.split("/").filter(Boolean) : [];
  if (lead.platform === "telegram") return path.find((part) => part !== "s") ?? null;
  if (lead.platform === "facebook" && path[0] === "groups") return path[1] ?? null;
  if (lead.platform === "reddit" && path[0] === "r") return path[1] ? `r/${path[1]}` : null;
  return null;
}

const emptyRow = (name: string): ReportRow => ({ name, found: 0, contacted: 0, interested: 0, clients: 0 });

/** Clients first: a source with one client is worth more than one with fifty posts. */
const byValue = (a: ReportRow, b: ReportRow) =>
  b.clients - a.clients || b.interested - a.interested || b.contacted - a.contacted || b.found - a.found;

/**
 * Counts what happened inside the period: a request on the day it was found, and a stage on the day it was
 * reached. A client found last month who agreed this week counts as a client of this week. `history` keeps the
 * stages of a student who refused later; a lead without one is counted by its present stage.
 */
export function buildReport(
  leads: Lead[],
  period: ReportPeriod,
  now = Date.now(),
  history: ReadonlyMap<string, StageDates> = new Map(),
): Report {
  const since = period === "all" ? -Infinity : now - Number(period) * DAY_MS;
  const inPeriod = (iso: string | null) => (iso ? Date.parse(iso) >= since : period === "all");

  const count = (nameOf: (lead: Lead) => string | null): ReportRow[] => {
    const rows = new Map<string, ReportRow>();
    for (const lead of leads) {
      const name = nameOf(lead);
      if (name === null || kindOf(lead) !== "request") continue;
      const row = rows.get(name) ?? emptyRow(name);
      const present = stageOf(lead);
      const dates: StageDates = { ...(present && { [present]: lead.stage_at }), ...history.get(lead.id) };
      const step = STAGES.findLastIndex((stage) => stage in dates && inPeriod(dates[stage] ?? null));
      if (inPeriod(lead.collected_at)) row.found += 1;
      if (step >= 0) row.contacted += 1;
      if (step >= 1) row.interested += 1;
      if (step >= 2) row.clients += 1;
      rows.set(name, row);
    }
    return [...rows.values()].filter((row) => row.found || row.contacted).toSorted(byValue);
  };
  return {
    total: count(() => "total")[0] ?? emptyRow("total"),
    platforms: count((lead) => lead.platform),
    groups: count(groupOf),
    queries: count((lead) => lead.query),
    people: count((lead) => lead.assignee),
  };
}
