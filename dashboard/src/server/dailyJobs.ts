import { ASKS_HOUR, DAY_MS, SUMMARY_HOUR } from "@/lib/constants";
import { askMessage } from "@/lib/pricing";
import { dayOf, hourOf } from "@/lib/saudiTime";
import { summaryOf } from "@/lib/summary";
import { isTelegramReady } from "./env";
import { joinedGroups, lastSearchAt, listLeads } from "./leadsRepo";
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

/** The day's numbers, then the requests that still wait, each with its buttons. */
export const sendSummary = (now = Date.now()) =>
  post({
    step: "daily",
    ...summaryOf(
      {
        leads: listLeads(),
        tasks: readBoard(now).today.tasks,
        prices: readPrices(),
        searchedAt: lastSearchAt(),
        joined: joinedGroups(new Date(now - DAY_MS).toISOString()),
      },
      now,
    ),
  });

/** A ready message for each provider of the day, to the team's group. A person sends it on. */
export const sendAsks = (): Promise<{ cards: number }> =>
  post({
    step: "asks",
    asks: readPrices().queue.map(({ id, task }) => ({ id, task, message: askMessage(task) })),
  });

const JOBS = {
  asks: { hour: ASKS_HOUR, doneOn: "last_asks_on", send: sendAsks },
  summary: { hour: SUMMARY_HOUR, doneOn: "last_summary_on", send: sendSummary },
} as const;
type Job = keyof typeof JOBS;
const NAMES: Job[] = ["asks", "summary"];
const shared = globalThis as typeof globalThis & { leadHunterDailyTries?: Partial<Record<Job, number>> };
const tries = () => (shared.leadHunterDailyTries ??= {});

export function isJobDue(name: Job, now: number): boolean {
  const settings = readSettings();
  const { hour, doneOn } = JOBS[name];
  if (settings.handed_over_at || hourOf(now) < hour || settings[doneOn] === dayOf(now)) return false;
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
