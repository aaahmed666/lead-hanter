// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BACKUPS_KEPT, DAY_MS } from "@/lib/constants";
import { keepBackup } from "./backup";
import { listStageDates, listTalks } from "./progressRepo";

const NOW = Date.parse("2026-12-30T12:00:00Z");
let dir: string;
const file = (name: string) => path.join(dir, "data", name);
const run = (sql: string) => {
  const db = new DatabaseSync(file("leads.db"));
  db.exec(sql);
  db.close();
};

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "lh-"));
  mkdirSync(path.join(dir, "data"));
  vi.stubEnv("LEAD_HUNTER_DIR", dir);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  delete (globalThis as { leadHunterBackupFailedAt?: number }).leadHunterBackupFailedAt;
  rmSync(dir, { recursive: true });
});

it("reads the last word of each conversation and every stage, and nothing before Python makes the tables", () => {
  expect([listTalks().size, listStageDates().size]).toEqual([0, 0]);
  run("CREATE TABLE leads (id TEXT)");
  expect([listTalks().size, listStageDates().size]).toEqual([0, 0]);
  run(`CREATE TABLE talks (peer INTEGER, lead_id TEXT, status TEXT);
    CREATE TABLE talk_messages (id INTEGER PRIMARY KEY, peer INTEGER, at TEXT, side TEXT, text TEXT);
    CREATE TABLE lead_stages (lead_id TEXT, stage TEXT, step INTEGER, at TEXT);
    INSERT INTO talks VALUES (7, 'a', 'waiting');
    INSERT INTO talk_messages (peer, at, side, text) VALUES (7, 't1', 'us', 'x'), (7, 't2', 'them', 'y'), (8, 't3', 'us', 'z');
    INSERT INTO lead_stages VALUES ('a', 'replied', 0, 't1'), ('a', 'agreed', 2, 't2');`);
  expect(Object.fromEntries(listTalks())).toEqual({ a: { status: "waiting", side: "them", at: "t2" } });
  expect(Object.fromEntries(listStageDates())).toEqual({ a: { replied: "t1", agreed: "t2" } });
});

it("copies the database once a day and keeps the newest copies", () => {
  keepBackup(NOW);
  expect(existsSync(file("backups"))).toBe(false);
  run("CREATE TABLE leads (id TEXT); INSERT INTO leads VALUES ('first')");
  keepBackup(NOW);
  run("INSERT INTO leads VALUES ('second')");
  keepBackup(NOW + 60_000);
  const copy = new DatabaseSync(file("backups/leads-2026-12-30.db"), { readOnly: true });
  expect(copy.prepare("SELECT id FROM leads").all()).toMatchObject([{ id: "first" }]);
  copy.close();
  if (process.platform !== "win32")
    expect(statSync(file("backups/leads-2026-12-30.db")).mode & 0o777).toBe(0o600);
  writeFileSync(file("backups/mine.db"), "");
  for (let day = 1; day <= BACKUPS_KEPT; day++) keepBackup(NOW + day * DAY_MS);
  const names = readdirSync(file("backups")).toSorted();
  expect(names).toHaveLength(BACKUPS_KEPT + 1);
  expect(names).toContain("mine.db");
  expect(names).not.toContain("leads-2026-12-30.db");
});

it("a copy that fails is tried again after an hour, not every minute", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  writeFileSync(file("leads.db"), "not a database, only text long enough to be read as one".repeat(20));
  keepBackup(NOW);
  keepBackup(NOW + 60_000);
  expect(error).toHaveBeenCalledTimes(1);
  keepBackup(NOW + 61 * 60_000);
  expect(error).toHaveBeenCalledTimes(2);
});
