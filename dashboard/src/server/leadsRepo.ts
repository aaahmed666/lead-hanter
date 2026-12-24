import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { LIMITS } from "@/lib/constants";
import { stageOf } from "@/lib/leads";
import { FEEDBACKS, STATUSES, type Lead, type LeadPatch, type QueryStats } from "@/types";
import { ApiError } from "./http";
import { dbPath } from "./paths";

const COLUMNS =
  "id, platform, text, url, published_at, collected_at, score, intent, status, query, feedback, note, availability, service, university, specialty, country, stage_at, (SELECT contact FROM contacts WHERE lead_id = leads.id) AS contact";
const BUSY_TIMEOUT = "PRAGMA busy_timeout = 3000";

/** Python owns the schema. No file yet means the tool has not run, which is an empty list and not an error. */
function withDb<T>(fallback: T, readOnly: boolean, run: (db: DatabaseSync) => T): T {
  if (!existsSync(dbPath())) return fallback;
  const db = new DatabaseSync(dbPath(), { readOnly });
  try {
    db.exec(BUSY_TIMEOUT);
    return run(db);
  } finally {
    db.close();
  }
}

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
  const { status, feedback, note } = body;
  const valid =
    Object.keys(body).length > 0 &&
    Object.keys(body).every((key) => ["status", "feedback", "note"].includes(key)) &&
    (status === undefined || STATUSES.some((s) => s === status)) &&
    (feedback === undefined || feedback === null || FEEDBACKS.some((f) => f === feedback)) &&
    (note === undefined || note === null || (typeof note === "string" && note.length <= LIMITS.NOTE));
  if (!valid) throw new ApiError(422, "invalid_body");
  return typeof note === "string"
    ? { ...(body as LeadPatch), note: note.trim() || null }
    : (body as LeadPatch);
}

export function updateLead(id: string, patch: LeadPatch): Lead {
  const updated = withDb<Lead | null>(null, false, (db) => {
    // Keys were checked against a fixed list in parsePatch, so they are safe in the statement.
    const keys = Object.keys(patch) as (keyof LeadPatch)[];
    const values: Record<string, string | null> = Object.fromEntries(
      keys.map((key) => [key, patch[key] ?? null]),
    );
    // Sending the same stage again restarts its reminder.
    if (patch.status) values.stage_at = stageOf({ status: patch.status }) ? new Date().toISOString() : null;
    const assignments = Object.keys(values).map((key) => `${key} = ?`);
    db.prepare(`UPDATE leads SET ${assignments.join(", ")} WHERE id = ?`).run(...Object.values(values), id);
    return readLead(db, id);
  });
  if (!updated) throw new ApiError(404, "lead_not_found");
  return updated;
}

type RunRow = NonNullable<QueryStats["last_run"]> & { query: string };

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
