import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { MAX_PRICE, MAX_TASK_DAYS } from "@/lib/constants";
import { selectPrices } from "@/lib/pricing";
import { TASK_CODES, type PricesPage, type Provider, type ProviderAction } from "@/types/providers";
import { ApiError } from "./errors";
import { dbPath } from "./paths";

const hasTable = (db: DatabaseSync) =>
  Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'providers'").get());

/** Python makes the table on its first run after the update. Until then there is nobody to ask. */
export function listProviders(): Provider[] {
  if (!existsSync(dbPath())) return [];
  const db = new DatabaseSync(dbPath(), { readOnly: true });
  try {
    if (!hasTable(db)) return [];
    return db
      .prepare("SELECT * FROM providers")
      .all()
      .map((row) => ({ ...row }) as unknown as Provider);
  } finally {
    db.close();
  }
}

export const readPrices = (): PricesPage => selectPrices(listProviders());

const isAmount = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 && value <= max;

export function parseAction({ id, action, task, price, days }: Record<string, unknown>): ProviderAction {
  const code = TASK_CODES.find((one) => one === task);
  if (typeof id === "string") {
    if (action === "asked" && code) return { id, action, task: code };
    if (action === "reminded" || action === "closed" || action === "reopened") return { id, action };
    if (action === "quoted") {
      if (!isAmount(price, MAX_PRICE) || (days !== null && !isAmount(days, MAX_TASK_DAYS)))
        throw new ApiError(422, "invalid_price");
      return { id, action, price, days };
    }
  }
  throw new ApiError(422, "invalid_body");
}

function toColumns(change: ProviderAction, me: string): Record<string, string | number | null> {
  const now = new Date().toISOString();
  switch (change.action) {
    case "asked":
      return { status: "asked", task: change.task, asked_at: now, asked_by: me, reminded_at: null };
    case "reminded":
      return { reminded_at: now };
    case "quoted":
      return { status: "quoted", price: change.price, days: change.days };
    case "closed":
      return { status: "closed" };
    case "reopened":
      return {
        status: "new",
        task: null,
        asked_at: null,
        asked_by: null,
        reminded_at: null,
        price: null,
        days: null,
      };
  }
}

export function changeProvider(change: ProviderAction, me: string): PricesPage {
  if (!existsSync(dbPath())) throw new ApiError(404, "provider_not_found");
  const db = new DatabaseSync(dbPath());
  try {
    db.exec("PRAGMA busy_timeout = 3000");
    const columns = toColumns(change, me);
    // The names come from toColumns alone, so they are safe in the statement.
    const assignments = Object.keys(columns).map((key) => `${key} = ?`);
    // Two people work from one list: whoever writes to a provider first has them.
    const guard = change.action === "asked" ? " AND status = 'new'" : "";
    const known = hasTable(db) && db.prepare("SELECT status FROM providers WHERE id = ?").get(change.id);
    if (!known) throw new ApiError(404, "provider_not_found");
    const { changes } = db
      .prepare(`UPDATE providers SET ${assignments.join(", ")} WHERE id = ?${guard}`)
      .run(...Object.values(columns), change.id);
    if (!changes) throw new ApiError(409, "provider_taken");
  } finally {
    db.close();
  }
  return readPrices();
}
