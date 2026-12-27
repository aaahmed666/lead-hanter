import { isTelegramReady } from "./env";
import { envPath } from "./paths";
import { createWorker, fileDate } from "./worker";

/** Takes the presses and notes from the Telegram cards, and tells the team when a student writes. */
export const {
  state: botState,
  keep: keepBot,
  stop: stopBot,
} = createWorker("--bot", () => (isTelegramReady() ? fileDate(envPath()) : null));
