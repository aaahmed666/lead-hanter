export interface Automation {
  auto_search: boolean;
  every_hours: number;
  /** Set in .env. The values never reach the page. */
  telegram_ready: boolean;
  youtube_ready: boolean;
  /** Reads the student groups the user joined on Telegram. */
  telegram_reader: WorkerState;
  /** Takes the presses and notes from the Telegram cards. */
  telegram_bot: WorkerState;
}

export type WorkerState = "running" | "stopped" | "signed_out";

export type TelegramStep =
  | { step: "token"; token: string }
  | { step: "start"; code: string }
  | { step: "test" }
  | { step: "summary" }
  | { step: "asks" };
