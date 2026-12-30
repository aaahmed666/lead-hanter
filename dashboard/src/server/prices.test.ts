// @vitest-environment node
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PATCH } from "@/app/api/prices/route";
import { POST as telegram } from "@/app/api/telegram/route";
import { askMessage } from "@/lib/pricing";
import type { PricesPage } from "@/types/providers";
import { isJobDue, runDailyJobs } from "./dailyJobs";
import { writeSettings } from "./settings";
import { botState, keepBot, stopBot } from "./telegramBot";

let dir: string;
/** A new process can take over a second to start on a busy machine. */
const SLOW = { timeout: 4000 };
const file = (name: string) => path.join(dir, name);
const HEADERS = { host: "localhost:3010", "content-type": "application/json" };
const request = (method: string, body?: unknown) =>
  new Request("http://localhost:3010/api/prices", {
    method,
    headers: HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const change = async (body: unknown) => {
  const response = await PATCH(request("PATCH", body));
  return [response.status, (await response.json()) as PricesPage & { code?: string }] as const;
};
const fakePython = (script: string) => {
  mkdirSync(file(".venv/bin"), { recursive: true });
  writeFileSync(file(".venv/bin/python"), `#!/bin/sh\n${script}\n`);
  chmodSync(file(".venv/bin/python"), 0o755);
};
const linkBot = () => writeFileSync(file(".env"), "TELEGRAM_BOT_TOKEN=t\nTELEGRAM_CHAT_ID=42\n");

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "lh-"));
  mkdirSync(file("data"));
  const db = new DatabaseSync(file("data/leads.db"));
  db.exec(`CREATE TABLE leads (id TEXT PRIMARY KEY, platform TEXT, text TEXT, url TEXT, published_at TEXT, collected_at TEXT,
    score INTEGER, intent TEXT, status TEXT, query TEXT, feedback TEXT, note TEXT, availability TEXT, service TEXT,
    university TEXT, specialty TEXT, country TEXT, stage_at TEXT, assignee TEXT);
    CREATE TABLE contacts (lead_id TEXT PRIMARY KEY, contact TEXT, created_at TEXT);
    CREATE TABLE query_runs (id INTEGER PRIMARY KEY, run_at TEXT, source TEXT, query TEXT, status TEXT, found INT, relevant INT, ads INT);
    CREATE TABLE providers (id TEXT PRIMARY KEY, platform TEXT, text TEXT, url TEXT, published_at TEXT, collected_at TEXT,
    status TEXT DEFAULT 'new', task TEXT, asked_at TEXT, asked_by TEXT, reminded_at TEXT, price REAL, days REAL, note TEXT);
    CREATE TABLE provider_messages (id INTEGER PRIMARY KEY, provider_id TEXT, at TEXT, side TEXT, by TEXT, text TEXT);
    INSERT INTO providers (id, platform, text, url, collected_at) VALUES ('p-1', 'x', 'تدقيق لغوي', 'https://x.com/a/status/1', '2026-12-01');`);
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO leads VALUES ('x-1','x','نص','',?,?,9,'idea','new',NULL,NULL,NULL,NULL,'idea',NULL,NULL,'sa',NULL,NULL)",
  ).run(now, now);
  db.close();
  vi.stubEnv("LEAD_HUNTER_DIR", dir);
});
afterEach(async () => {
  await stopBot();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const key of ["leadHunterWorkers", "leadHunterDailyTries"]) Reflect.deleteProperty(globalThis, key);
  rmSync(dir, { recursive: true });
});

describe("prices", () => {
  it("follows a provider from the first message to the price", async () => {
    expect(await (await GET(request("GET"))).json()).toMatchObject({
      queue: [{ id: "p-1", task: "D" }],
      left_today: 10,
    });
    const [, asked] = await change({ id: "p-1", action: "asked", task: "D" });
    expect(asked).toMatchObject({ queue: [], left_today: 9, waiting: [{ id: "p-1", asked_by: "owner" }] });
    expect(asked.asked.map((one) => one.id)).toEqual(["p-1"]);
    const [, quoted] = await change({ id: "p-1", action: "quoted", price: 250, days: null });
    expect(quoted.prices[3]).toMatchObject({ quotes: 1, median: 250 });
    expect((await change({ id: "p-1", action: "reopened" }))[1].queue[0]).toMatchObject({ price: null });
  });
  it.each([
    [{ id: "p-1", action: "asked", task: "Z" }, 422, "invalid_body"],
    [{ id: "p-1", action: "drop" }, 422, "invalid_body"],
    [{ id: "p-1", action: "quoted", price: 0, days: null }, 422, "invalid_price"],
    [{ id: "p-1", action: "quoted", price: 5, days: "x" }, 422, "invalid_price"],
    [{ id: "nope", action: "closed" }, 404, "provider_not_found"],
  ])("refuses %j", async (body, status, code) => {
    expect(await change(body)).toEqual([status, { code }]);
  });
  it("does not let two people ask the same provider", async () => {
    await change({ id: "p-1", action: "asked", task: "A" });
    expect(await change({ id: "p-1", action: "asked", task: "B" })).toEqual([
      409,
      { code: "provider_taken" },
    ]);
  });
  it("keeps what we wrote, and shows the group each step", async () => {
    linkBot();
    fakePython(`printf '%s\\n' "$(cat)" >> steps; echo '{"sent":true}'`);
    const steps = () => readFileSync(file("steps"), "utf8").trim().split("\n");
    const [, page] = await change({ id: "p-1", action: "asked", task: "D" });
    expect(page.asked[0]?.messages).toMatchObject([{ side: "us", by: "owner", text: askMessage("D") }]);
    await vi.waitFor(() => expect(steps()).toHaveLength(1), SLOW);
    await change({ id: "p-1", action: "quoted", price: 250, days: 2, answer: "250 ريال" });
    await vi.waitFor(() => expect(steps()).toHaveLength(2), SLOW);
    expect(steps().map((line) => JSON.parse(line) as object)).toEqual([
      { step: "talk", id: "p-1", by: "owner", fresh: true },
      { step: "talk", id: "p-1", by: "owner", fresh: false, answer: "250 ريال" },
    ]);
    const [, again] = await change({ id: "p-1", action: "reopened" });
    expect(again.queue[0]?.messages).toEqual([]);
  });
  it("is empty before Python has made the table", async () => {
    const db = new DatabaseSync(file("data/leads.db"));
    db.exec("DROP TABLE providers");
    db.close();
    expect(await (await GET(request("GET"))).json()).toMatchObject({ queue: [], new_total: 0 });
  });
});

describe("the daily summary", () => {
  const report = Date.parse("2026-12-27T07:05:00Z"); // 9:05 in Cairo
  it("goes once a day, at nine in the morning, with the requests that wait", async () => {
    fakePython(`cat > stdin; echo run >> runs; echo '{"sent":true,"cards":1}'`);
    expect(isJobDue("summary", report)).toBe(false);
    linkBot();
    writeSettings({ last_asks_on: "2026-12-27" });
    expect(isJobDue("summary", report - 3_600_000)).toBe(false);
    await runDailyJobs(report);
    expect(JSON.parse(readFileSync(file("stdin"), "utf8"))).toMatchObject({ step: "daily", leads: ["x-1"] });
    await runDailyJobs(report + 3_600_000);
    expect(readFileSync(file("runs"), "utf8")).toBe("run\n");
    expect(isJobDue("summary", report + 24 * 3_600_000)).toBe(true);
  });
  it("is tried again after a failure, but not every minute", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    fakePython("exit 1");
    linkBot();
    await runDailyJobs(report);
    expect(isJobDue("summary", report + 60_000)).toBe(false);
    expect(isJobDue("summary", report + 15 * 60_000)).toBe(true);
    writeSettings({ handed_over_at: "2026-12-27" });
    expect(isJobDue("summary", report + 15 * 60_000)).toBe(false);
  });
  it("brings the messages for the providers in the morning", async () => {
    fakePython(`cat > stdin; echo '{"sent":true,"cards":1}'`);
    linkBot();
    const morning = Date.parse("2026-12-27T07:00:00Z");
    expect(isJobDue("asks", morning - 1)).toBe(false);
    await runDailyJobs(morning);
    expect(JSON.parse(readFileSync(file("stdin"), "utf8"))).toMatchObject({
      step: "asks",
      asks: [{ id: "p-1", task: "D" }],
    });
    expect(isJobDue("asks", morning + 3_600_000)).toBe(false);
  });
  it("is sent now when asked from the settings", async () => {
    fakePython(`cat > stdin; echo '{"sent":true,"cards":3}'`);
    const response = await telegram(request("POST", { step: "summary" }));
    expect(await response.json()).toEqual({ cards: 3 });
  });
});

it("runs the bot once it is linked, and stops it before a new token", async () => {
  fakePython('echo "$@" >> runs; [ "$2" = "--bot" ] && cat > /dev/null; echo "{\\"bot\\":\\"b\\"}"');
  keepBot();
  expect([botState(), existsSync(file("runs"))]).toEqual(["signed_out", false]);
  linkBot();
  keepBot();
  await vi.waitFor(() => expect(readFileSync(file("runs"), "utf8")).toBe("main.py --bot\n"));
  expect(botState()).toBe("running");
  await telegram(request("POST", { step: "token", token: "1:a" }));
  expect(botState()).toBe("stopped");
});
