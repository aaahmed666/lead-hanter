import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { settingsPath } from "./paths";

interface Settings {
  auto_search: boolean;
  every_hours: number;
  /** Kept on disk, so a restart does not start another search too early. */
  last_auto_at: string | null;
  /** The Saudi day of the last summary sent to Telegram. */
  last_summary_on: string | null;
  /** The same for the messages to providers. */
  last_asks_on: string | null;
  /** When this machine gave the work to another. It neither searches nor saves until it takes it back. */
  handed_over_at: string | null;
}
const DEFAULTS: Settings = {
  auto_search: false,
  every_hours: 6,
  last_auto_at: null,
  last_summary_on: null,
  last_asks_on: null,
  handed_over_at: null,
};

export function readSettings(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(readFileSync(settingsPath(), "utf8")) as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}

export function writeSettings(change: Partial<Settings>) {
  mkdirSync(path.dirname(settingsPath()), { recursive: true });
  const temporary = `${settingsPath()}.tmp`;
  writeFileSync(temporary, JSON.stringify({ ...readSettings(), ...change }, null, 2));
  renameSync(temporary, settingsPath());
}
