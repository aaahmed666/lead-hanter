import { telegramSessionPath } from "./paths";
import { createWorker, fileDate } from "./worker";

/** Reads the student groups the user joined. A new sign-in changes the session file. */
export const {
  state: readerState,
  keep: keepReading,
  stop: stopReading,
} = createWorker("--listen", () => fileDate(telegramSessionPath()));
