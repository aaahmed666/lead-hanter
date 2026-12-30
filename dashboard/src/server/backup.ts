import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { BACKUPS_KEPT } from "@/lib/constants";
import { dayOf } from "@/lib/saudiTime";
import { backupsPath, dbPath } from "./paths";

const NAME = /^leads-\d{4}-\d{2}-\d{2}\.db$/;
const RETRY_MS = 60 * 60_000;
const shared = globalThis as typeof globalThis & { leadHunterBackupFailedAt?: number };

/** One copy of the requests a day, beside them. It guards against a damaged file or a wrong delete, not a lost disk. */
export function keepBackup(now = Date.now()): void {
  const target = path.join(backupsPath(), `leads-${dayOf(now)}.db`);
  if (!existsSync(dbPath()) || existsSync(target)) return;
  if (now - (shared.leadHunterBackupFailedAt ?? -Infinity) < RETRY_MS) return;
  const unfinished = `${target}.tmp`;
  try {
    mkdirSync(backupsPath(), { recursive: true, mode: 0o700 });
    rmSync(unfinished, { force: true });
    const db = new DatabaseSync(dbPath(), { readOnly: true });
    try {
      db.exec("PRAGMA busy_timeout = 3000");
      // Whole even while Python writes, which copying the file is not.
      db.prepare("VACUUM INTO ?").run(unfinished);
    } finally {
      db.close();
    }
    chmodSync(unfinished, 0o600);
    renameSync(unfinished, target);
    const old = readdirSync(backupsPath())
      .filter((name) => NAME.test(name))
      .toSorted()
      .slice(0, -BACKUPS_KEPT);
    for (const name of old) rmSync(path.join(backupsPath(), name), { force: true });
  } catch (error) {
    shared.leadHunterBackupFailedAt = now;
    console.error("today's backup was not made:", error);
  }
}
