import { keepBackup } from "./backup";
import { readSearchRun, startSearchRun } from "./searchRun";
import { runDailyJobs } from "./dailyJobs";
import { readSettings, writeSettings } from "./settings";
import { keepBot } from "./telegramBot";
import { keepReading } from "./telegramReader";

const TICK_MS = 60_000;
const HOUR_MS = 3_600_000;
/** Continuous search rests after a failed run, so a CAPTCHA nobody solves does not ring all day. */
const REST_MS = 30 * 60_000;
const shared = globalThis as typeof globalThis & { leadHunterTimer?: NodeJS.Timeout };

export function isSearchDue(now: number): boolean {
  const { auto_search, every_hours, last_auto_at, handed_over_at } = readSettings();
  const run = readSearchRun();
  if (!auto_search || handed_over_at || run.running) return false;
  if (every_hours === 0) {
    // A search that never started leaves no finish time, only the noted one.
    const failedAt = run.ok === false ? run.finished_at : run.started_at ? null : last_auto_at;
    return failedAt === null || now - Date.parse(failedAt) >= REST_MS;
  }
  const last = Date.parse(last_auto_at ?? run.started_at ?? "");
  return Number.isNaN(last) || now - last >= every_hours * HOUR_MS;
}

/** Works only while this server runs, which means only while the user's machine is on. */
export function tick(now = Date.now()) {
  if (!isSearchDue(now)) return;
  // Noted before the start, so a search that cannot start is not tried again every minute.
  writeSettings({ last_auto_at: new Date(now).toISOString() });
  try {
    startSearchRun();
  } catch (error) {
    console.error("automatic search did not start:", error);
  }
}

export function startScheduler() {
  if (shared.leadHunterTimer) return;
  const keepWorking = () => {
    keepReading();
    keepBot();
  };
  keepWorking();
  shared.leadHunterTimer = setInterval(() => {
    keepWorking();
    keepBackup();
    tick();
    void runDailyJobs();
  }, TICK_MS);
  shared.leadHunterTimer.unref();
}
