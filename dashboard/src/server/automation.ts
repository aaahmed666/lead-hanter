import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { SEARCH_EVERY_HOURS } from "@/lib/constants";
import type { Automation } from "@/types";
import { ApiError } from "./http";
import { envPath, settingsPath } from "./paths";
import { readerState } from "./telegramReader";

interface Settings {
  auto_search: boolean;
  every_hours: number;
  /** Kept on disk, so a restart does not start another search too early. */
  last_auto_at: string | null;
}
const DEFAULTS: Settings = { auto_search: false, every_hours: 6, last_auto_at: null };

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

/** The tool's own .env, for this server only. Never send a value to the page. */
export const readEnv = (): Record<string, string | undefined> =>
  existsSync(envPath()) ? parseEnv(readFileSync(envPath(), "utf8")) : {};

export function readAutomation(): Automation {
  const { auto_search, every_hours } = readSettings();
  const env = readEnv();
  return {
    auto_search,
    every_hours,
    telegram_ready: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID),
    youtube_ready: Boolean(env.YOUTUBE_API_KEY),
    telegram_reader: readerState(),
  };
}

export function saveAutomation({ auto_search, every_hours }: Record<string, unknown>): Automation {
  if (typeof auto_search !== "boolean" || !SEARCH_EVERY_HOURS.some((hours) => hours === every_hours))
    throw new ApiError(422, "invalid_body");
  writeSettings({ auto_search, every_hours: Number(every_hours) });
  return readAutomation();
}
