import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { SEARCH_EVERY_HOURS } from "@/lib/constants";
import type { Automation } from "@/types";
import { ApiError } from "./http";
import { envPath } from "./paths";
import { readSettings, writeSettings } from "./settings";
import { readerState } from "./telegramReader";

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
