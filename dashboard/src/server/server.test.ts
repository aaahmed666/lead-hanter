// @vitest-environment node
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import { PATCH } from "@/app/api/leads/[id]/route";
import { GET as getLeads } from "@/app/api/leads/route";
import { GET as getConfig, PUT } from "@/app/api/search-config/route";
import { GET as getRun, POST as startRun } from "@/app/api/search-run/route";

const CONFIG = `# top comment
keywords:
  - "مشروع تخرج" # keep me
search_queries:
  - 'site:x.com "مشروع تخرج"'
  - "second"
exclude_keywords: []
search_agents: { x: { every_hours: 1 } }
search_engine:
  delay_seconds: [3, 6]      # spacing
scoring:
  help: ["محتاج حد"]
  question: ["كيف"]
`;
let dir: string;

function seedDb() {
  mkdirSync(path.join(dir, "data"));
  const db = new DatabaseSync(path.join(dir, "data/leads.db"));
  db.exec(`CREATE TABLE leads (id TEXT PRIMARY KEY, platform TEXT, text TEXT, url TEXT, author_hint TEXT, published_at TEXT,
    collected_at TEXT, score INTEGER, intent TEXT, status TEXT, notified_at TEXT, query TEXT, feedback TEXT, note TEXT, availability TEXT,
    service TEXT, university TEXT, specialty TEXT, country TEXT, stage_at TEXT, assignee TEXT);
    CREATE TABLE contacts (lead_id TEXT PRIMARY KEY, contact TEXT, created_at TEXT);
    CREATE TABLE query_runs (id INTEGER PRIMARY KEY, run_at TEXT, source TEXT, query TEXT, status TEXT, found INT, relevant INT, ads INT);
    INSERT INTO leads VALUES ('x-1','x','نص','https://x.com','','2026-12-01','2026-12-02',5,'idea','new',NULL,'second','good',NULL,NULL,'idea',NULL,NULL,'sa',NULL,NULL);
    INSERT INTO query_runs VALUES (1,'2026-12-01','s','second','blocked',0,0,0),(2,'2026-12-02','s','second','ok',9,3,2);`);
  db.close();
}
const request = (url: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost:3010${url}`, {
    method,
    headers: {
      host: "localhost:3010",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const patch = (id: string, body: unknown, headers = {}) =>
  PATCH(request(`/api/leads/${id}`, "PATCH", body, headers), { params: Promise.resolve({ id }) });

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "lh-"));
  writeFileSync(path.join(dir, "config.yaml"), CONFIG);
  vi.stubEnv("LEAD_HUNTER_DIR", dir);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true });
});

describe("leads", () => {
  it("is an empty list before the tool has ever run", async () => {
    expect(await (await getLeads(request("/api/leads"))).json()).toMatchObject({ items: [], total: 0 });
    expect((await patch("x-1", { note: "a" })).status).toBe(404);
  });
  it("is an empty list while the first run is still making the tables", async () => {
    mkdirSync(path.join(dir, "data"));
    writeFileSync(path.join(dir, "data/leads.db"), "");
    expect(await (await getLeads(request("/api/leads"))).json()).toMatchObject({ items: [], total: 0 });
  });

  it("saves a rating and a note", async () => {
    seedDb();
    expect(await (await patch("x-1", { feedback: "ad", note: "  منافس " })).json()).toMatchObject({
      feedback: "ad",
      note: "منافس",
    });
    expect(await (await patch("x-1", { note: " ", feedback: null })).json()).toMatchObject({
      feedback: null,
      note: null,
    });
    expect((await patch("nope", { note: "a" })).status).toBe(404);
  });
  it.each([{}, { url: "x" }, { status: "zzz" }, { feedback: "zzz" }, { note: "a".repeat(1001) }, []])(
    "refuses body %#",
    async (body) => {
      seedDb();
      expect((await patch("x-1", body)).status).toBe(422);
    },
  );
  it("dates each stage, and restarts the clock when a student is reminded", async () => {
    seedDb();
    const stage = async (body: unknown) => (await (await patch("x-1", body)).json()).stage_at;
    const first = await stage({ status: "replied" });
    expect(Date.now() - Date.parse(first)).toBeLessThan(5000);
    expect(await stage({ note: "سأل عن السعر" })).toBe(first);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await stage({ status: "replied" })).not.toBe(first);
    expect(await stage({ status: "reviewed" })).toBeNull();
  });
  it("answers this machine, and refuses strangers and other pages", async () => {
    seedDb();
    expect((await patch("x-1", { note: "a" }, { origin: "https://evil.com" })).status).toBe(403);
    expect((await patch("x-1", { note: "a" }, { origin: "http://localhost:3010" })).status).toBe(200);
    expect((await getLeads(request("/api/leads", "GET", undefined, { host: "evil.com" }))).status).toBe(401);
  });
});

describe("search config", () => {
  const read = async () => (await getConfig(request("/api/search-config"))).json();
  const put = async (list: string, phrases: unknown, version?: string) =>
    PUT(request("/api/search-config", "PUT", { version: version ?? (await read()).version, list, phrases }));

  it("joins each phrase with its latest run and your ratings", async () => {
    seedDb();
    const config = await read();
    expect(config.signals).toEqual(["محتاج حد"]);
    expect(config.stats).toMatchObject([
      { last_run: null, leads: 0 },
      { last_run: { status: "ok", found: 9 }, leads: 1, good: 1 },
    ]);
  });
  const local = () => path.join(dir, "data/config.local.yaml");
  it("keeps a change beside config.yaml, and forgets it when it is taken back", async () => {
    const res = await put("search_queries", ['site:x.com "مشروع تخرج"', 'ابي "فكرة"']);
    expect(res.status).toBe(200);
    expect(readFileSync(path.join(dir, "config.yaml"), "utf8")).toBe(CONFIG);
    expect((await read()).search_queries).toEqual(['site:x.com "مشروع تخرج"', 'ابي "فكرة"']);
    expect((await res.json()).version).toBe((await read()).version);
    expect(parse(readFileSync(local(), "utf8"))).toEqual({
      lists: { search_queries: { add: ['ابي "فكرة"'], remove: ["second"] } },
    });
    expect((await put("search_queries", ['site:x.com "مشروع تخرج"', "second"])).status).toBe(200);
    expect(existsSync(local())).toBe(false);
  });
  it("receives the phrases of an update, and keeps the other local settings", async () => {
    mkdirSync(path.join(dir, "data"));
    writeFileSync(local(), "set: { min_score: 5 }\n");
    expect((await put("search_queries", ["second", "on"])).status).toBe(200);
    writeFileSync(
      path.join(dir, "config.yaml"),
      CONFIG.replace('  - "second"', '  - "second"\n  - "update"'),
    );
    expect((await read()).search_queries).toEqual(["second", "update", "on"]);
    expect(readFileSync(local(), "utf8")).toContain('"on"');
    expect(parse(readFileSync(local(), "utf8")).set).toEqual({ min_score: 5 });
  });
  it.each(["- a", "lists: [a]", "lists: { keywords: [a] }", "set: 1", "a: ["])(
    "does not write over a local file with a mistake: %s",
    async (text) => {
      mkdirSync(path.join(dir, "data"));
      writeFileSync(local(), text);
      expect((await getConfig(request("/api/search-config"))).status).toBe(500);
      expect((await put("keywords", ["a"], "v")).status).toBe(500);
      expect(readFileSync(local(), "utf8")).toBe(text);
    },
  );
  it("fills a list that was empty", async () => {
    expect((await put("exclude_keywords", ["نوفر لك"])).status).toBe(200);
    expect((await read()).exclude_keywords).toEqual(["نوفر لك"]);
  });
  it("refuses a stale version, bad phrases and an empty search", async () => {
    expect((await put("keywords", ["a"], "stale")).status).toBe(409);
    for (const bad of [[""], ["a", "a"], [1], "a", []]) expect((await put("keywords", bad)).status).toBe(422);
    expect((await put("scoring", ["a"])).status).toBe(422);
    expect(readFileSync(path.join(dir, "config.yaml"), "utf8")).toBe(CONFIG);
  });
});

describe("search run", () => {
  const start = (headers = {}, body = {}) => startRun(request("/api/search-run", "POST", body, headers));
  const state = async () => (await getRun(request("/api/search-run"))).json();
  const fakePython = (script: string) => {
    mkdirSync(path.join(dir, ".venv/bin"), { recursive: true });
    writeFileSync(path.join(dir, ".venv/bin/python"), `#!/bin/sh\n${script}\n`);
    chmodSync(path.join(dir, ".venv/bin/python"), 0o755);
  };

  it("says when Python is not installed, and refuses another site's page", async () => {
    expect(await (await start()).json()).toEqual({ code: "python_missing" });
    fakePython("exit 0");
    expect((await start({ origin: "https://evil.example" })).status).toBe(403);
    expect((await state()).running).toBe(false);
  });
  it("runs one search at a time with fixed arguments, then reports how it ended", async () => {
    fakePython('echo "$@" > args; sleep 0.3');
    expect((await start()).status).toBe(200);
    expect((await start()).status).toBe(409);
    await vi.waitFor(
      async () => expect(await state()).toMatchObject({ running: false, ok: true, added: 0 }),
      3000,
    );
    expect(readFileSync(path.join(dir, "args"), "utf8").trim()).toBe("main.py --interactive");
    for (const agent of ["myspace", "--add", 1]) expect((await start({}, { agent })).status).toBe(422);
    expect((await start({}, { agent: "x" })).status).toBe(200);
    await vi.waitFor(async () => expect((await state()).running).toBe(false), 3000);
    expect(readFileSync(path.join(dir, "args"), "utf8").trim()).toBe("main.py --interactive --agent x");
    fakePython("exit 2");
    await start();
    await vi.waitFor(async () => expect(await state()).toMatchObject({ running: false, ok: false }), 3000);
  });
});
