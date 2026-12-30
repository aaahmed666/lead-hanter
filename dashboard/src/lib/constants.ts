export const PAGE_SIZE = 10;
export const DEBOUNCE_MS = { SEARCH: 300 } as const;
export const UI_DELAYS = { UNDO_TOAST: 8000 } as const;
export const LIMITS = {
  PHRASE: 200,
  PHRASES: 200,
  NOTE: 1000,
  POST: 4000,
  URL: 1000,
  TASK: 200,
  TASKS: 50,
} as const;
/** New providers written to in a day. More looks like spam to the platforms. */
export const ASKS_PER_DAY = 10;
export const MIN_QUOTES = 5;
export const COMPANY_SHARE = 0.35;
export const MAX_PRICE = 100_000;
export const MAX_TASK_DAYS = 365;
/** The hour of the morning report by the owner's clock in Egypt, and how many waiting requests go with it. */
export const SUMMARY_HOUR = 9;
/** The Saudi hour when the messages for the day's providers reach the group. */
export const ASKS_HOUR = 10;
export const SUMMARY_CARDS = 10;
export const COOKIES = { LANG: "lh-lang", THEME: "lh-theme" } as const;
export const DAY_MS = 86_400_000;
export const TASK_HISTORY_DAYS = 60;
export const TODAY_SIZE = 10;
/** Days a post stays in "answer today", and days without an answer before a reminder. */
export const TODAY_MAX_AGE = 30;
export const REMIND_AFTER_DAYS = 2;
/** Daily copies of the database that stay on the machine. */
export const BACKUPS_KEPT = 14;
/** 0 means again as soon as the last one ends. */
export const SEARCH_EVERY_HOURS = [0, 1, 3, 6, 12, 24] as const;
