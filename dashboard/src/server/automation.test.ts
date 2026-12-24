// @vitest-environment node
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as tryAlarm } from "@/app/api/alarm/route";
import { GET as getAutomation, PUT as putAutomation } from "@/app/api/automation/route";
import { DELETE as deleteContact } from "@/app/api/leads/[id]/contact/route";
import { POST as addLead } from "@/app/api/leads/route";
import { GET as getPipeline } from "@/app/api/pipeline/route";
import { GET as getReport } from "@/app/api/report/route";
import { POST as pullSite } from "@/app/api/site-requests/route";
import { POST as telegram } from "@/app/api/telegram/route";
import { GET as getToday } from "@/app/api/today/route";
import { isSearchDue, tick } from "./scheduler";

let dir: string;
let site: Server | undefined;
const HEADERS = { host: "localhost:3010", "content-type": "application/json" };
const request = (url: string, method = "GET", body?: unknown, headers = {}) =>
  new Request(`http://localhost:3010${url}`, {
    method,
    headers: { ...HEADERS, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const file = (name: string) => path.join(dir, name);
const fakePython = (script: string) => {
  mkdirSync(file(".venv/bin"), { recursive: true });
  writeFileSync(file(".venv/bin/python"), `#!/bin/sh\n${script}\n`);
  chmodSync(file(".venv/bin/python"), 0o755);
};
const ANSWER = `echo '{"result":"added","id":"x-1"}'`;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "lh-"));
  mkdirSync(file("data"));
  const db = new DatabaseSync(file("data/leads.db"));
  db.exec(`CREATE TABLE leads (id TEXT PRIMARY KEY, platform TEXT, text TEXT, url TEXT, published_at TEXT, collected_at TEXT,
    score INTEGER, intent TEXT, status TEXT, query TEXT, feedback TEXT, note TEXT, availability TEXT, service TEXT,
    university TEXT, specialty TEXT, country TEXT, stage_at TEXT, assignee TEXT);
    CREATE TABLE contacts (lead_id TEXT PRIMARY KEY, contact TEXT, created_at TEXT);
    INSERT INTO contacts VALUES ('x-1', '0550000000', '2026-12-01');`);
  db.prepare(
    `INSERT INTO leads VALUES ('x-1','x','نص','',?,?,9,'idea','new',NULL,NULL,NULL,NULL,'idea',NULL,NULL,'sa',NULL,NULL)`,
  ).run(new Date().toISOString(), new Date().toISOString());
  db.close();
  vi.stubEnv("LEAD_HUNTER_DIR", dir);
});
afterEach(() => {
  site?.close();
  site = undefined;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  delete (globalThis as { leadHunterRun?: unknown }).leadHunterRun;
  rmSync(dir, { recursive: true });
});

describe("quick add", () => {
  const add = (body: unknown, headers = {}) => addLead(request("/api/leads", "POST", body, headers));
  it("hands the post to Python on stdin and answers with the saved lead", async () => {
    fakePython(`echo "$@" > args; cat > stdin; ${ANSWER}`);
    const response = await add({ text: "ابي احد $(touch hacked)", url: "", platform: "whatsapp" });
    expect(await response.json()).toMatchObject({ result: "added", lead: { id: "x-1", service: "idea" } });
    expect(readFileSync(file("args"), "utf8").trim()).toBe("main.py --add");
    expect(JSON.parse(readFileSync(file("stdin"), "utf8"))).toMatchObject({ platform: "whatsapp" });
    expect(existsSync(file("hacked"))).toBe(false);
  });
  it.each([
    ['echo \'{"error":"text_needed"}\'', 422, "text_needed"],
    ['echo \'{"error":"something else"}\'', 500, "add_failed"],
    ["exit 1", 500, "add_failed"],
  ])("explains %s", async (script, status, code) => {
    fakePython(script);
    const response = await add({ url: "https://t.me/a/1" });
    expect([response.status, await response.json()]).toEqual([status, { code }]);
  });
  it("refuses an empty, oversized or foreign request before Python starts", async () => {
    fakePython("touch started");
    expect((await add({ text: "  " })).status).toBe(422);
    expect((await add({ text: "a".repeat(4001) })).status).toBe(422);
    expect((await add({ text: "a", platform: "../x" })).status).toBe(422);
    expect((await add({ text: "a" }, { origin: "https://evil.example" })).status).toBe(403);
    expect(existsSync(file("started"))).toBe(false);
  });
});

it("serves the day, the pipeline and the report, and deletes a contact alone", async () => {
  expect(await (await getToday(request("/api/today"))).json()).toMatchObject({
    items: [{ id: "x-1", contact: "0550000000" }],
    due: 0,
  });
  expect(await (await getPipeline(request("/api/pipeline"))).json()).toMatchObject({ due: [] });
  expect(await (await getReport(request("/api/report?period=zzz"))).json()).toMatchObject({
    total: { found: 1 },
  });
  const remove = (id: string) =>
    deleteContact(request(`/api/leads/${id}/contact`, "DELETE", {}), { params: Promise.resolve({ id }) });
  expect(await (await remove("x-1")).json()).toMatchObject({ id: "x-1", contact: null });
  expect((await remove("nope")).status).toBe(404);
});

describe("automation", () => {
  const put = (body: unknown) => putAutomation(request("/api/automation", "PUT", body));
  it("is off at first, saves a change, and never shows a secret", async () => {
    writeFileSync(file(".env"), "TELEGRAM_BOT_TOKEN=secret-token\nTELEGRAM_CHAT_ID=42\nYOUTUBE_API_KEY=\n");
    const text = await (await getAutomation(request("/api/automation"))).text();
    expect(JSON.parse(text)).toEqual({
      auto_search: false,
      every_hours: 6,
      telegram_ready: true,
      youtube_ready: false,
      site_ready: false,
    });
    expect(text).not.toContain("secret-token");
    expect(await (await put({ auto_search: true, every_hours: 3 })).json()).toMatchObject({
      auto_search: true,
      every_hours: 3,
    });
    expect((await put({ auto_search: true, every_hours: 1 })).status).toBe(422);
  });
  it("searches when due, once per interval, even across a restart", async () => {
    fakePython("echo run >> runs");
    const start = Date.now();
    await tick(start);
    expect(existsSync(file("runs"))).toBe(false);
    await put({ auto_search: true, every_hours: 3 });
    await tick(start);
    await vi.waitFor(() => expect(readFileSync(file("runs"), "utf8")).toBe("run\n"));
    delete (globalThis as { leadHunterRun?: unknown }).leadHunterRun;
    expect(isSearchDue(start + 2.9 * 3_600_000)).toBe(false);
    expect(isSearchDue(start + 3 * 3_600_000)).toBe(true);
  });
  it("waits a whole interval after a search that could not start", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await put({ auto_search: true, every_hours: 3 });
    await tick();
    expect(isSearchDue(Date.now() + 60_000)).toBe(false);
  });
});

describe("requests from the public site", () => {
  const item = { id: "r1", text: "محتاجة خطة", contact: "0551111111", created_at: "2026-12-23T10:00:00Z" };
  const calls: string[] = [];
  const openSite = async (status = 200) => {
    calls.length = 0;
    site = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        calls.push(`${req.method} ${req.url} ${req.headers.authorization} ${body}`.trim());
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify({ items: [item, { id: 5 }] }));
      });
    });
    await new Promise<void>((resolve) => site?.listen(0, "127.0.0.1", resolve));
    const { port } = site.address() as AddressInfo;
    writeFileSync(file(".env"), `SITE_URL=http://127.0.0.1:${port}\nSITE_TOKEN=t0ken\n`);
  };
  const pull = async () => {
    const response = await pullSite(request("/api/site-requests", "POST", {}));
    return [response.status, await response.json()];
  };

  it("does nothing until the site is set", async () => expect(await pull()).toEqual([200, { added: 0 }]));
  it("saves each request here before deleting it there", async () => {
    await openSite();
    fakePython(`cat > stdin; ${ANSWER}`);
    expect(await pull()).toEqual([200, { added: 1 }]);
    expect(JSON.parse(readFileSync(file("stdin"), "utf8"))).toEqual({ ...item, source: "site" });
    expect(calls).toEqual(["GET /api/inbox Bearer t0ken", 'DELETE /api/inbox Bearer t0ken {"id":"r1"}']);
  });
  it("keeps the request on the site when saving fails", async () => {
    await openSite();
    fakePython("exit 1");
    expect((await pull())[0]).toBe(500);
    expect(calls).toHaveLength(1);
  });
  it("looks at the site on its own every ten minutes, not every minute", async () => {
    await openSite();
    fakePython(`cat > stdin; ${ANSWER}`);
    const looks = () => calls.filter((call) => call.startsWith("GET")).length;
    const start = Date.now() + 1e9;
    await tick(start);
    await tick(start + 60_000);
    expect(looks()).toBe(1);
    await tick(start + 600_000);
    expect(looks()).toBe(2);
  });
  it("says so when the site refuses, or its address is not safe", async () => {
    await openSite(401);
    expect(await pull()).toEqual([502, { code: "site_unreachable" }]);
    writeFileSync(file(".env"), "SITE_URL=http://example.com\nSITE_TOKEN=t0ken\n");
    expect(await pull()).toEqual([502, { code: "site_unreachable" }]);
  });
});

describe("telegram", () => {
  const step = async (body: unknown) => {
    const response = await telegram(request("/api/telegram", "POST", body));
    return [response.status, await response.json()];
  };
  it("passes the token on stdin and never sends it back", async () => {
    fakePython(`echo "$@" > args; cat > stdin; echo '{"bot":"my_bot","code":"c","token":"123:secret"}'`);
    expect(await step({ step: "token", token: "123:secret" })).toEqual([200, { bot: "my_bot", code: "c" }]);
    expect(readFileSync(file("args"), "utf8").trim()).toBe("main.py --telegram");
    expect(readFileSync(file("stdin"), "utf8")).toContain("123:secret");
  });
  it("explains a refusal, and refuses an unknown step", async () => {
    fakePython(`echo '{"error":"telegram_start_missing"}'`);
    expect(await step({ step: "start", code: "c" })).toEqual([422, { code: "telegram_start_missing" }]);
    expect((await step({ step: "hack" }))[0]).toBe(422);
    fakePython("exit 1");
    expect(await step({ step: "test" })).toEqual([500, { code: "telegram_failed" }]);
  });
});

it("plays the alarm through Python, and says when it could not", async () => {
  fakePython(`echo "$@" > args; echo '{"played":true}'`);
  expect((await tryAlarm(request("/api/alarm", "POST", {}))).status).toBe(200);
  expect(readFileSync(file("args"), "utf8").trim()).toBe("main.py --alarm");
  fakePython("exit 1");
  expect(await (await tryAlarm(request("/api/alarm", "POST", {}))).json()).toEqual({ code: "alarm_failed" });
});
