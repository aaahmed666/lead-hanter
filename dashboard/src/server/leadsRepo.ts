import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { LIMITS } from "@/lib/constants";
import { stageOf } from "@/lib/leads";
import { isTakenByOther } from "@/lib/team";
import { FEEDBACKS, STATUSES, type Lead, type LeadPatch, type QueryStats, type Viewer } from "@/types";
import { ApiError } from "./http";
import { dbPath } from "./paths";

const COLUMNS =
  "id, platform, text, url, published_at, collected_at, score, intent, status, query, feedback, note, availability, service, university, specialty, country, stage_at, assignee, (SELECT contact FROM contacts WHERE lead_id = leads.id) AS contact";
const BUSY_TIMEOUT = "PRAGMA busy_timeout = 3000";

/** Python owns the schema. No file or no tables yet means its first run is not ready, which is an empty list and not an error. */
export function withDb<T>(fallback: T, readOnly: boolean, run: (db: DatabaseSync) => T): T {
  if (!existsSync(dbPath())) return fallback;
  const db = new DatabaseSync(dbPath(), { readOnly });
  try {
    db.exec(BUSY_TIMEOUT);
    return hasTables(db, "leads") ? run(db) : fallback;
  } finally {
    db.close();
  }
}

export const hasTables = (db: DatabaseSync, ...names: string[]) =>
  names.every((name) =>
    db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name),
  );

// node:sqlite types rows as plain records; the column list above matches Lead.
export const listLeads = (): Lead[] =>
  withDb<Lead[]>([], true, (db) =>
    db
      .prepare(`SELECT ${COLUMNS} FROM leads`)
      .all()
      .map((row) => ({ ...row }) as unknown as Lead),
  );

function readLead(db: DatabaseSync, id: string): Lead | null {
  const row = db.prepare(`SELECT ${COLUMNS} FROM leads WHERE id = ?`).get(id);
  return row ? ({ ...row } as unknown as Lead) : null;
}

export function getLead(id: string): Lead {
  const lead = withDb<Lead | null>(null, true, (db) => readLead(db, id));
  if (!lead) throw new ApiError(404, "lead_not_found");
  return lead;
}

/** The student's contact is the only personal detail kept, so it can go while the request stays. */
export function deleteContact(id: string): Lead {
  withDb(null, false, (db) => {
    db.prepare("DELETE FROM contacts WHERE lead_id = ?").run(id);
    return null;
  });
  return getLead(id);
}

export function parsePatch(body: Record<string, unknown>): LeadPatch {
  const { status, feedback, note, claim } = body;
  const valid =
    Object.keys(body).length > 0 &&
    Object.keys(body).every((key) => ["status", "feedback", "note", "claim"].includes(key)) &&
    (status === undefined || STATUSES.some((s) => s === status)) &&
    (claim === undefined || typeof claim === "boolean") &&
    (feedback === undefined || feedback === null || FEEDBACKS.some((f) => f === feedback)) &&
    (note === undefined || note === null || (typeof note === "string" && note.length <= LIMITS.NOTE));
  if (!valid) throw new ApiError(422, "invalid_body");
  return typeof note === "string"
    ? { ...(body as LeadPatch), note: note.trim() || null }
    : (body as LeadPatch);
}

/** What to write in the row: the plain values, when the stage began, and who has the student. */
function toColumns({ claim, ...patch }: LeadPatch, lead: Lead, me: string) {
  const columns: Record<string, string | null> = { ...patch };
  const stage = patch.status ? stageOf({ status: patch.status }) : null;
  // Sending the same stage again restarts its reminder.
  if (patch.status) columns.stage_at = stage ? new Date().toISOString() : null;
  if (claim !== undefined) columns.assignee = claim ? me : null;
  // Whoever writes to a student first has taken them.
  else if (stage && lead.assignee === null) columns.assignee = me;
  return columns;
}

export function updateLead(id: string, patch: LeadPatch, { name, owner }: Viewer): Lead {
  const updated = withDb<Lead | null>(null, false, (db) => {
    // Locked before the read, so two people who press at the same moment cannot both take one student.
    db.exec("BEGIN IMMEDIATE");
    try {
      const lead = readLead(db, id);
      if (!lead) return null;
      const isRelease = patch.claim === false && owner;
      const touchesClaim = patch.claim !== undefined || (patch.status && stageOf({ status: patch.status }));
      if (touchesClaim && !isRelease && isTakenByOther(lead, name)) throw new ApiError(409, "lead_taken");
      const columns = toColumns(patch, lead, name);
      // Keys come from the fixed list in parsePatch and from toColumns, so they are safe in the statement.
      const assignments = Object.keys(columns).map((key) => `${key} = ?`);
      db.prepare(`UPDATE leads SET ${assignments.join(", ")} WHERE id = ?`).run(
        ...Object.values(columns),
        id,
      );
      const saved = readLead(db, id);
      db.exec("COMMIT");
      return saved;
    } finally {
      // An error, or nothing to change: leave the row as it was.
      if (db.isTransaction) db.exec("ROLLBACK");
    }
  });
  if (!updated) throw new ApiError(404, "lead_not_found");
  return updated;
}

type RunRow = NonNullable<QueryStats["last_run"]> & { query: string };

/** The last time a search engine answered. */
export const lastSearchAt = (): string | null =>
  withDb<string | null>(null, true, (db) => {
    const row = db.prepare("SELECT MAX(run_at) AS at FROM query_runs WHERE status = 'ok'").get();
    return typeof row?.at === "string" ? row.at : null;
  });

/** Telegram groups the reader joined since then (`../src/groups.py`). Python makes the table on its next run. */
export const joinedGroups = (since: string): string[] =>
  withDb<string[]>([], true, (db) => {
    if (!hasTables(db, "groups")) return [];
    return db
      .prepare("SELECT title FROM groups WHERE status = 'joined' AND at >= ? ORDER BY at")
      .all(since)
      .map((row) => String(row.title));
  });

/** Every phrase a search engine has answered, with what it found on topic so far. */
export const answeredQueries = (): { query: string; relevant: number }[] =>
  withDb<{ query: string; relevant: number }[]>([], true, (db) =>
    db
      .prepare("SELECT query, SUM(relevant) AS relevant FROM query_runs WHERE status = 'ok' GROUP BY query")
      .all()
      .map((row) => ({ query: String(row.query), relevant: Number(row.relevant) })),
  );

export function queryStats(queries: string[]): QueryStats[] {
  const leads = listLeads();
  const runs = withDb<RunRow[]>([], true, (db) =>
    db
      .prepare(
        `SELECT query, run_at, status, found, relevant, ads FROM query_runs
         WHERE id IN (SELECT MAX(id) FROM query_runs GROUP BY query)`,
      )
      .all()
      .map((row) => ({ ...row }) as unknown as RunRow),
  );
  return queries.map((query) => {
    const own = leads.filter((lead) => lead.query === query);
    const run = runs.find((row) => row.query === query);
    return {
      query,
      last_run: run
        ? { run_at: run.run_at, status: run.status, found: run.found, relevant: run.relevant, ads: run.ads }
        : null,
      leads: own.length,
      good: own.filter((lead) => lead.feedback === "good").length,
      rejected: own.filter((lead) => lead.feedback === "ad" || lead.feedback === "irrelevant").length,
    };
  });
}
