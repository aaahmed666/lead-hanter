import { readSettings, writeSettings } from "./automation";
import { readSearchRun, startSearchRun } from "./searchRun";
import { pullSiteRequests } from "./siteRequests";

const TICK_MS = 60_000;
const HOUR_MS = 3_600_000;
/** Each look at the hosted site uses some of its free monthly allowance. */
const SITE_EVERY_MS = 10 * TICK_MS;
const shared = globalThis as typeof globalThis & { leadHunterTimer?: NodeJS.Timeout; siteCheckedAt?: number };

export function isSearchDue(now: number): boolean {
  const { auto_search, every_hours, last_auto_at } = readSettings();
  if (!auto_search || readSearchRun().running) return false;
  const last = Date.parse(last_auto_at ?? readSearchRun().started_at ?? "");
  return Number.isNaN(last) || now - last >= every_hours * HOUR_MS;
}

/** Works only while this server runs, which means only while the user's machine is on. */
export async function tick(now = Date.now()) {
  if (isSearchDue(now)) {
    // Noted before the start, so a search that cannot start is not tried again every minute.
    writeSettings({ last_auto_at: new Date(now).toISOString() });
    try {
      startSearchRun();
    } catch (error) {
      console.error("automatic search did not start:", error);
    }
  }
  if (now - (shared.siteCheckedAt ?? -Infinity) < SITE_EVERY_MS) return;
  shared.siteCheckedAt = now;
  await pullSiteRequests().catch((error: unknown) => console.error("site requests did not load:", error));
}

export function startScheduler() {
  if (shared.leadHunterTimer) return;
  shared.leadHunterTimer = setInterval(() => void tick(), TICK_MS);
  shared.leadHunterTimer.unref();
}
