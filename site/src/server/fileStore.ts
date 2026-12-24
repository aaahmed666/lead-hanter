import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { InboxItem, RequestStore } from "./store";

function withDb<T>(run: (db: DatabaseSync) => T): T {
  const file = path.resolve(process.env.SITE_DB || "data/requests.db");
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  try {
    db.exec(`PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, service TEXT NOT NULL,
        specialty TEXT NOT NULL, university TEXT NOT NULL, text TEXT NOT NULL, contact TEXT NOT NULL)`);
    return run(db);
  } finally {
    db.close();
  }
}

/** One file on this machine's disk: for the local copy, or a server that keeps its disk. */
export const fileStore: RequestStore = {
  count: async () =>
    withDb(
      (db) => (db.prepare("SELECT COUNT(*) AS waiting FROM requests").get() as { waiting: number }).waiting,
    ),
  add: async (item) =>
    withDb((db) => {
      db.prepare("INSERT INTO requests VALUES (?, ?, ?, ?, ?, ?, ?)").run(
        item.id,
        item.created_at,
        item.service,
        item.specialty,
        item.university,
        item.text,
        item.contact,
      );
    }),
  list: async (limit) =>
    withDb((db) =>
      db
        .prepare("SELECT * FROM requests ORDER BY created_at LIMIT ?")
        .all(limit)
        .map((row) => ({ ...row }) as unknown as InboxItem),
    ),
  remove: async (id) =>
    withDb((db) => {
      db.prepare("DELETE FROM requests WHERE id = ?").run(id);
    }),
};
