import { SUMMARY_HOUR } from "@/lib/constants";
import { dayOf, hourOf } from "@/lib/saudiTime";
import { summaryOf } from "@/lib/summary";
import { isTelegramReady } from "./env";
import { lastSearchAt, listLeads } from "./leadsRepo";
import { readPrices } from "./providersRepo";
import { askPython } from "./python";
import { readSettings, writeSettings } from "./settings";
import { readBoard } from "./tasks";

const RETRY_MS = 15 * 60_000;
const shared = globalThis as typeof globalThis & { leadHunterSummaryTry?: number };

/** Sends the day's numbers, then the requests that still wait, each with its buttons. */
export async function sendSummary(now = Date.now()): Promise<{ cards: number }> {
  const summary = summaryOf(
    {
      leads: listLeads(),
      tasks: readBoard(now).today.tasks,
      prices: readPrices(),
      searchedAt: lastSearchAt(),
    },
    now,
  );
  const { cards } = await askPython(
    "--telegram",
    { step: "daily", ...summary },
    ["telegram_not_ready", "telegram_unreachable", "telegram_token_invalid"],
    "telegram_failed",
  );
  return { cards: Number(cards) || 0 };
}

export function isSummaryDue(now: number): boolean {
  const { last_summary_on, handed_over_at } = readSettings();
  if (handed_over_at || hourOf(now) < SUMMARY_HOUR || last_summary_on === dayOf(now)) return false;
  return now - (shared.leadHunterSummaryTry ?? 0) >= RETRY_MS && isTelegramReady();
}

/** Once a day. A failed one is tried again after a quarter of an hour. */
export async function sendDueSummary(now = Date.now()): Promise<void> {
  if (!isSummaryDue(now)) return;
  shared.leadHunterSummaryTry = now;
  try {
    await sendSummary(now);
    writeSettings({ last_summary_on: dayOf(now) });
  } catch (error) {
    console.error("the daily summary was not sent:", error);
  }
}
