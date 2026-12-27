import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { envPath } from "./paths";

/** The tool's own .env, for this server only. Never send a value to the page. */
export const readEnv = (): Record<string, string | undefined> =>
  existsSync(envPath()) ? parseEnv(readFileSync(envPath(), "utf8")) : {};

export function isTelegramReady(): boolean {
  const env = readEnv();
  return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);
}
