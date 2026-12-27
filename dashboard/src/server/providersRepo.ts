import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { LIMITS, MAX_PRICE, MAX_TASK_DAYS } from "@/lib/constants";
import { askMessage, REMINDER, selectPrices } from "@/lib/pricing";
import {
  TASK_CODES,
  type PricesPage,
  type Provider,
  type ProviderAction,
  type ProviderMessage,
} from "@/types/providers";
import { ApiError } from "./errors";
import { dbPath } from "./paths";

const hasTable = (db: DatabaseSync, name = "providers") =>
  Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name));

function readMessages(db: DatabaseSync): Map<string, ProviderMessage[]> {
  const byProvider = new Map<string, ProviderMessage[]>();
  if (!hasTable(db, "provider_messages")) return byProvider;
  const rows = db.prepare("SELECT provider_id, at, side, by, text FROM provider_messages ORDER BY id").all();
  for (const { provider_id, ...message } of rows) {
    const id = String(provider_id);
    byProvider.set(id, [...(byProvider.get(id) ?? []), message as unknown as ProviderMessage]);
  }
  return byProvider;
}

/** Python makes the table on its first run after the update. Until then there is nobody to ask. */
export function listProviders(): Provider[] {
  if (!existsSync(dbPath())) return [];
  const db = new DatabaseSync(dbPath(), { readOnly: true });
  try {
    if (!hasTable(db)) return [];
    const messages = readMessages(db);
    return db
      .prepare("SELECT * FROM providers")
      .all()
      .map((row) => ({ ...row, messages: messages.get(String(row.id)) ?? [] }) as unknown as Provider);
  } finally {
    db.close();
  }
}

export const readPrices = (): PricesPage => selectPrices(listProviders());

const isAmount = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 && value <= max;

export function parseAction({
  id,
  action,
  task,
  price,
  days,
  answer,
}: Record<string, unknown>): ProviderAction {
  const code = TASK_CODES.find((one) => one === task);
  if (typeof id === "string") {
    if (action === "asked" && code) return { id, action, task: code };
    if (action === "reminded" || action === "closed" || action === "reopened") return { id, action };
    if (action === "quoted") {
      if (!isAmount(price, MAX_PRICE) || (days !== null && !isAmount(days, MAX_TASK_DAYS)))
        throw new ApiError(422, "invalid_price");
      if (answer !== undefined && (typeof answer !== "string" || answer.length > LIMITS.POST))
        throw new ApiError(422, "invalid_body");
      return { id, action, price, days, answer };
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

/** Keeps what we wrote. Their answers are saved by Python, which removes contact details first. */
function recordMessage(db: DatabaseSync, change: ProviderAction, me: string): void {
  if (!hasTable(db, "provider_messages")) return;
  // Reopened: nobody was asked after all.
  if (change.action === "reopened")
    db.prepare("DELETE FROM provider_messages WHERE provider_id = ?").run(change.id);
  if (change.action !== "asked" && change.action !== "reminded") return;
  const text = change.action === "asked" ? askMessage(change.task) : REMINDER;
  db.prepare("INSERT INTO provider_messages (provider_id, at, side, by, text) VALUES (?, ?, 'us', ?, ?)").run(
    change.id,
    new Date().toISOString(),
    me,
    text,
  );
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
    recordMessage(db, change, me);
  } finally {
    db.close();
  }
  return readPrices();
}
