import { SEARCH_EVERY_HOURS } from "@/lib/constants";
import type { Automation } from "@/types";
import { isTelegramReady, readEnv } from "./env";
import { ApiError } from "./http";
import { readSettings, writeSettings } from "./settings";
import { botState } from "./telegramBot";
import { readerState } from "./telegramReader";

export function readAutomation(): Automation {
  const { auto_search, every_hours } = readSettings();
  return {
    auto_search,
    every_hours,
    telegram_ready: isTelegramReady(),
    youtube_ready: Boolean(readEnv().YOUTUBE_API_KEY),
    telegram_reader: readerState(),
    telegram_bot: botState(),
  };
}

export function saveAutomation({ auto_search, every_hours }: Record<string, unknown>): Automation {
  if (typeof auto_search !== "boolean" || !SEARCH_EVERY_HOURS.some((hours) => hours === every_hours))
    throw new ApiError(422, "invalid_body");
  writeSettings({ auto_search, every_hours: Number(every_hours) });
  return readAutomation();
}
