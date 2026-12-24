import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { RequestForm } from "@/lib/requestForm";

/** More than this waiting means abuse, or a dashboard that is not collecting. */
export const MAX_WAITING = 500;
const PAGE = 50;

export interface InboxItem {
  id: string;
  created_at: string;
  service: string;
  specialty: string;
  university: string;
  text: string;
  contact: string;
}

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

/** The university and the deadline go in the text too: the dashboard knows only the universities on its list. */
const toText = ({ details, university, deadline }: RequestForm) =>
  `${details.trim()}\nالجامعة: ${university.trim()}\nالتسليم: ${deadline}`;

/** False when the inbox is full. */
export const saveRequest = (form: RequestForm): boolean =>
  withDb((db) => {
    const { waiting } = db.prepare("SELECT COUNT(*) AS waiting FROM requests").get() as { waiting: number };
    if (waiting >= MAX_WAITING) return false;
    db.prepare("INSERT INTO requests VALUES (?, ?, ?, ?, ?, ?, ?)").run(
      randomUUID(),
      new Date().toISOString(),
      form.service,
      form.specialty,
      form.university.trim(),
      toText(form),
      form.contact.trim(),
    );
    return true;
  });

export const listInbox = (): InboxItem[] =>
  withDb((db) =>
    db
      .prepare("SELECT * FROM requests ORDER BY created_at LIMIT ?")
      .all(PAGE)
      .map((row) => ({ ...row }) as unknown as InboxItem),
  );

/** Called once the dashboard has its own copy, so contacts do not stay on a public server. */
export const deleteRequest = (id: string) =>
  withDb((db) => {
    db.prepare("DELETE FROM requests WHERE id = ?").run(id);
  });
