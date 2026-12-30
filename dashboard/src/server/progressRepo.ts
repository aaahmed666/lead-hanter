import type { Stage } from "@/types";
import type { StageDates, Talk } from "@/types/progress";
import { hasTables, withDb } from "./leadsRepo";

// Python makes these tables on its next run. Until then there is nothing to add to the leads themselves.

/** The Telegram conversation of each student who has one, by the id of their request. */
export const listTalks = (): Map<string, Talk> =>
  withDb(new Map<string, Talk>(), true, (db) => {
    if (!hasTables(db, "talks", "talk_messages")) return new Map();
    const rows = db
      .prepare(
        `SELECT lead_id, status, side, at FROM talks
         JOIN talk_messages ON talk_messages.id = (SELECT MAX(id) FROM talk_messages WHERE peer = talks.peer)`,
      )
      .all();
    return new Map(
      rows.map(({ lead_id, status, side, at }) => [
        String(lead_id),
        { status: String(status), side: String(side), at: String(at) },
      ]),
    );
  });

/** The first time each request reached each stage, whatever happened to it later. */
export const listStageDates = (): Map<string, StageDates> =>
  withDb(new Map<string, StageDates>(), true, (db) => {
    const dates = new Map<string, StageDates>();
    if (!hasTables(db, "lead_stages")) return dates;
    for (const { lead_id, stage, at } of db.prepare("SELECT lead_id, stage, at FROM lead_stages").all())
      dates.set(String(lead_id), { ...dates.get(String(lead_id)), [stage as Stage]: String(at) });
    return dates;
  });
