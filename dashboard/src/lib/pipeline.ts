import { STAGES, type Lead, type PipelinePage, type Stage, type TodayPage } from "@/types";
import type { Talks } from "@/types/progress";
import { DAY_MS, REMIND_AFTER_DAYS, TODAY_MAX_AGE, TODAY_SIZE } from "./constants";
import { IN_VIEW, isAbroad, isUnavailable, kindOf, stageOf } from "./leads";
import { ageInDays, byPriority } from "./rank";
import { isTakenByOther, OWNER } from "./team";

const stageMs = (lead: Lead) => (lead.stage_at ? Date.parse(lead.stage_at) : 0);

const NO_TALKS: Talks = new Map();

/** The student wrote on Telegram and the team has not answered, nor recorded a stage since. */
export function isWaitingForUs(lead: Lead, talks: Talks): boolean {
  const talk = talks.get(lead.id);
  if (!talk || talk.status === "stopped" || !stageOf(lead) || lead.status === "done") return false;
  // `waiting` also covers our automatic "got the details", after which the last word is ours.
  return (talk.status === "waiting" || talk.side === "them") && Date.parse(talk.at) > stageMs(lead);
}

/** Written to, and no answer since our last message. */
export function isDue(lead: Lead, now: number, talks: Talks = NO_TALKS): boolean {
  const talk = talks.get(lead.id);
  if (lead.status !== "replied" || talk?.status === "stopped" || isWaitingForUs(lead, talks)) return false;
  const lastWord = talk?.side === "us" ? Math.max(stageMs(lead), Date.parse(talk.at)) : stageMs(lead);
  return now - lastWord >= REMIND_AFTER_DAYS * DAY_MS;
}

/** What the others took is theirs to answer and to remind. */
export function selectToday(
  all: Lead[],
  now = Date.now(),
  me: string = OWNER,
  talks: Talks = NO_TALKS,
): TodayPage {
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
  return { items, due: leads.filter((lead) => isDue(lead, now, talks)).length };
}

export function selectPipeline(leads: Lead[], now = Date.now(), talks: Talks = NO_TALKS): PipelinePage {
  const oldestFirst = leads
    .filter((lead) => stageOf(lead) && !(isUnavailable(lead) && lead.status === "replied"))
    .toSorted((a, b) => stageMs(a) - stageMs(b));
  const waiting = oldestFirst
    .filter((lead) => isWaitingForUs(lead, talks))
    .toSorted((a, b) => Date.parse(talks.get(a.id)?.at ?? "") - Date.parse(talks.get(b.id)?.at ?? ""));
  const inStage = (stage: Stage) =>
    oldestFirst
      .filter((lead) => lead.status === stage && !isDue(lead, now, talks) && !isWaitingForUs(lead, talks))
      .toReversed();
  return {
    waiting,
    due: oldestFirst.filter((lead) => isDue(lead, now, talks)),
    stages: Object.fromEntries(STAGES.map((stage) => [stage, inStage(stage)])) as Record<Stage, Lead[]>,
  };
}
