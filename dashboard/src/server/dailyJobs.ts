import { ASKS_HOUR, DAY_MS, SUMMARY_HOUR } from "@/lib/constants";
import { dayOf, hourOf, OWNER_ZONE } from "@/lib/saudiTime";
import { summaryOf } from "@/lib/summary";
import { readActivity } from "./activityRepo";
import { isTelegramReady } from "./env";
import { joinedGroups, lastSearchAt, listLeads } from "./leadsRepo";
import { listTalks } from "./progressRepo";
import { readPrices } from "./providersRepo";
import { askPython } from "./python";
import { readSettings, writeSettings } from "./settings";
import { readBoard } from "./tasks";

const RETRY_MS = 15 * 60_000;
const REFUSALS = ["telegram_not_ready", "telegram_unreachable", "telegram_token_invalid"];

const post = async (body: object): Promise<{ cards: number }> => {
  const { cards } = await askPython("--telegram", body, REFUSALS, "telegram_failed");
  return { cards: Number(cards) || 0 };
};

/** What was done and what waits, then the requests that still need an answer, each with its buttons. */
export function sendSummary(now = Date.now()) {
  // Python writes +00:00 where toISOString writes Z; both sort alike up to the second.
  const yesterday = new Date(now - DAY_MS).toISOString();
  return post({
    step: "daily",
    ...summaryOf(
      {
        leads: listLeads(),
        talks: listTalks(),
        tasks: readBoard(now).today.tasks,
        prices: readPrices(),
        searchedAt: lastSearchAt(),
        joined: joinedGroups(yesterday),
        activity: readActivity(yesterday),
      },
      now,
    ),
  });
}

/** The day's price questions. Python sends the Telegram ones; the others are ready messages in the team's group. */
export const sendAsks = (): Promise<{ cards: number }> =>
  post({
    step: "asks",
    asks: readPrices().queue.map(({ id, task }) => ({ id, task })),
  });

const JOBS = {
  asks: { hour: ASKS_HOUR, zone: undefined, doneOn: "last_asks_on", send: sendAsks },
  summary: { hour: SUMMARY_HOUR, zone: OWNER_ZONE, doneOn: "last_summary_on", send: sendSummary },
} as const;
type Job = keyof typeof JOBS;
const NAMES: Job[] = ["summary", "asks"];
const shared = globalThis as typeof globalThis & { leadHunterDailyTries?: Partial<Record<Job, number>> };
const tries = () => (shared.leadHunterDailyTries ??= {});

export function isJobDue(name: Job, now: number): boolean {
  const settings = readSettings();
  const { hour, zone, doneOn } = JOBS[name];
  if (settings.handed_over_at || hourOf(now, zone) < hour || settings[doneOn] === dayOf(now)) return false;
  return now - (tries()[name] ?? 0) >= RETRY_MS && isTelegramReady();
}

/** Each once a day. A failed one is tried again after a quarter of an hour. */
export async function runDailyJobs(now = Date.now()): Promise<void> {
  for (const name of NAMES) {
    if (!isJobDue(name, now)) continue;
    tries()[name] = now;
    try {
      await JOBS[name].send(now);
      writeSettings({ [JOBS[name].doneOn]: dayOf(now) });
    } catch (error) {
      console.error(`the daily ${name} was not sent:`, error);
    }
  }
}
