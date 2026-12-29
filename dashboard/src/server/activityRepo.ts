import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { Activity } from "@/lib/summary";
import { dbPath } from "./paths";

const EMPTY: Activity = { done: [], needs: [], toStudents: 0, toProviders: 0, talks: [] };
const TABLES = ["work_log", "outbox", "talks", "talk_messages"];

/** What the tool and the team did since then, and what waits for the owner. Python makes the tables on its next run. */
export function readActivity(since: string): Activity {
  if (!existsSync(dbPath())) return EMPTY;
  const db = new DatabaseSync(dbPath(), { readOnly: true });
  try {
    const found = db
      .prepare(
        `SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN (${TABLES.map(() => "?").join()})`,
      )
      .get(...TABLES);
    if (Number(found?.n) < TABLES.length) return EMPTY;
    const texts = (sql: string, ...values: string[]) =>
      db
        .prepare(sql)
        .all(...values)
        .map((row) => String(row.text));
    const sent = (students: number) =>
      Number(
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM outbox WHERE status = 'sent' AND at >= ? AND (target NOT LIKE 'provider:%') = ?",
          )
          .get(since, students)?.n ?? 0,
      );
    return {
      done: texts("SELECT text FROM work_log WHERE kind = 'done' AND at >= ? ORDER BY id", since),
      needs: texts("SELECT text FROM work_log WHERE kind = 'need' AND met_at IS NULL ORDER BY id"),
      toStudents: sent(1),
      toProviders: sent(0),
      talks: db
        .prepare(
          `SELECT status, (SELECT text FROM talk_messages WHERE peer = talks.peer AND side = 'them'
           ORDER BY id DESC LIMIT 1) AS last FROM talks WHERE status <> 'stopped'`,
        )
        .all()
        .map(({ status, last }) => ({ status: String(status), last: last === null ? null : String(last) })),
    };
  } finally {
    db.close();
  }
}
