import { STAGES, type Lead, type PipelinePage, type Stage, type TodayPage } from "@/types";
import { DAY_MS, REMIND_AFTER_DAYS, TODAY_MAX_AGE, TODAY_SIZE } from "./constants";
import { IN_VIEW, isAbroad, isUnavailable, kindOf, stageOf } from "./leads";
import { ageInDays, byPriority } from "./rank";
import { isTakenByOther, OWNER } from "./team";

const stageMs = (lead: Lead) => (lead.stage_at ? Date.parse(lead.stage_at) : 0);

/** Written to, and no answer recorded since. */
export const isDue = (lead: Lead, now: number) =>
  lead.status === "replied" && now - stageMs(lead) >= REMIND_AFTER_DAYS * DAY_MS;

/** What the others took is theirs to answer and to remind. */
export function selectToday(all: Lead[], now = Date.now(), me: string = OWNER): TodayPage {
  const leads = all.filter((lead) => !isTakenByOther(lead, me));
  const items = leads
    .filter(
      (lead) =>
        kindOf(lead) === "request" &&
        IN_VIEW.todo(lead) &&
        !isAbroad(lead) &&
        ageInDays(lead, now) <= TODAY_MAX_AGE,
    )
    .toSorted(byPriority(now))
    .slice(0, TODAY_SIZE);
  return { items, due: leads.filter((lead) => isDue(lead, now)).length };
}

export function selectPipeline(leads: Lead[], now = Date.now()): PipelinePage {
  const oldestFirst = leads
    .filter((lead) => stageOf(lead) && !(isUnavailable(lead) && lead.status === "replied"))
    .toSorted((a, b) => stageMs(a) - stageMs(b));
  const inStage = (stage: Stage) =>
    oldestFirst.filter((lead) => lead.status === stage && !isDue(lead, now)).toReversed();
  return {
    due: oldestFirst.filter((lead) => isDue(lead, now)),
    stages: Object.fromEntries(STAGES.map((stage) => [stage, inStage(stage)])) as Record<Stage, Lead[]>,
  };
}
