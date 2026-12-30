import type { Lead, Stage } from "./index";

/** A Telegram conversation with a student we wrote to. */
export interface Talk {
  /** `open`, `waiting`, `manual` or `stopped`, as in ../src/talks.py. */
  status: string;
  /** Who wrote last: `us` or `them`. */
  side: string;
  /** When. */
  at: string;
}
export type Talks = ReadonlyMap<Lead["id"], Talk>;

export type StageDates = Partial<Record<Stage, string>>;
