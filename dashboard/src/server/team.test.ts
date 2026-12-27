// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as playAlarm } from "@/app/api/alarm/route";
import { GET as getAutomation, PUT as putAutomation } from "@/app/api/automation/route";
import { DELETE as deleteContact } from "@/app/api/leads/[id]/contact/route";
import { PATCH } from "@/app/api/leads/[id]/route";
import { GET as getLeads } from "@/app/api/leads/route";
import { PUT as putConfig } from "@/app/api/search-config/route";
import { POST as join } from "@/app/api/session/route";
import { DELETE as removeMember, GET as getTeam, POST as addMember } from "@/app/api/team/route";
import { POST as telegram } from "@/app/api/telegram/route";
import { GET as getToday } from "@/app/api/today/route";
import type { Team } from "@/types";

const HOST = "some-words.trycloudflare.com";
let dir: string;
let address = 0;

const local = (method = "GET", body?: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost:3010/api", {
    method,
    headers: { host: "localhost:3010", "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
/** As Cloudflare hands it over: the public host, and headers of its own. */
const outside = (method = "GET", body?: unknown, headers: Record<string, string> = {}) =>
  local(method, body, {
    host: HOST,
    origin: `https://${HOST}`,
    "cf-ray": "1",
    "cf-connecting-ip": `10.0.0.${address}`,
    ...headers,
  });

const add = async (name: string): Promise<Team> => (await addMember(local("POST", { name }))).json();
const keyOf = (team: Team, name: string) =>
  team.members.find((member) => member.name === name)?.link?.split("#")[1] ?? "";
const enter = async (key: string) => {
  const response = await join(outside("POST", { key }));
  return { response, cookie: response.headers.get("set-cookie")?.split(";")[0] ?? "" };
};
const patch = (request: Request) => PATCH(request, { params: Promise.resolve({ id: "x-1" }) });
const codeOf = async (response: Response) => [response.status, (await response.json()).code];

beforeEach(() => {
  address += 1;
  dir = mkdtempSync(path.join(tmpdir(), "lh-"));
  mkdirSync(path.join(dir, "data"));
  const db = new DatabaseSync(path.join(dir, "data/leads.db"));
  db.exec(`CREATE TABLE leads (id TEXT PRIMARY KEY, platform TEXT, text TEXT, url TEXT, published_at TEXT, collected_at TEXT,
    score INTEGER, intent TEXT, status TEXT, query TEXT, feedback TEXT, note TEXT, availability TEXT, service TEXT,
    university TEXT, specialty TEXT, country TEXT, stage_at TEXT, assignee TEXT);
    CREATE TABLE contacts (lead_id TEXT PRIMARY KEY, contact TEXT, created_at TEXT);`);
  db.prepare(
    "INSERT INTO leads VALUES ('x-1','x','نص','',?,?,9,'idea','new',NULL,NULL,NULL,NULL,'idea',NULL,NULL,'sa',NULL,NULL)",
  ).run(new Date().toISOString(), new Date().toISOString());
  db.close();
  writeFileSync(path.join(dir, "data/share.json"), JSON.stringify({ url: `https://${HOST}` }));
  vi.stubEnv("LEAD_HUNTER_DIR", dir);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  rmSync(dir, { recursive: true });
});

describe("a person's link", () => {
  it("lets them in, and no one without it", async () => {
    const team = await add("سارة");
    expect(team.members[0]?.link).toMatch(new RegExp(`^https://${HOST}/today#[\\w-]{32}$`));
    expect(statSync(path.join(dir, "data/team.json")).mode & 0o777).toBe(0o600);
    expect(await codeOf(await getLeads(outside()))).toEqual([401, "signed_out"]);
    expect(await codeOf((await enter("wrong")).response)).toEqual([401, "link_ended"]);
    const { response, cookie } = await enter(keyOf(team, "سارة"));
    expect(response.headers.get("set-cookie")).toMatch(/^__Host-.*HttpOnly; Secure; SameSite=Lax$/);
    expect((await getLeads(outside("GET", undefined, { cookie }))).status).toBe(200);
    expect((await getLeads(outside("GET", undefined, { cookie: `${cookie}x` }))).status).toBe(401);
  });
  it("stops at once when it is changed or the person is removed, and after two weeks", async () => {
    const first = await enter(keyOf(await add("سارة"), "سارة"));
    const other = await enter(keyOf(await add("علي"), "علي"));
    const status = async (cookie: string) => (await getLeads(outside("GET", undefined, { cookie }))).status;
    const changed = await enter(keyOf(await add("سارة"), "سارة"));
    expect(await status(first.cookie)).toBe(401);
    expect(await status(changed.cookie)).toBe(200);
    await removeMember(local("DELETE", { name: "سارة" }));
    expect(await status(changed.cookie)).toBe(401);
    expect(await status(other.cookie)).toBe(200);
    vi.useFakeTimers({ now: Date.now() + 15 * 86_400_000 });
    expect(await status(other.cookie)).toBe(401);
  });
  it("is not shown while the dashboard is not shared", async () => {
    rmSync(path.join(dir, "data/share.json"));
    expect((await add("سارة")).members).toEqual([{ name: "سارة", link: null }]);
  });
  it("cannot be guessed one after another", async () => {
    for (let i = 0; i < 10; i++) expect((await enter("guess")).response.status).toBe(401);
    expect(await codeOf((await enter("guess")).response)).toEqual([429, "too_many_tries"]);
  });
  it.each(["", "owner", "Owner", "<b>", "a".repeat(31), 5])("refuses the name %s", async (name) => {
    expect(await codeOf(await addMember(local("POST", { name })))).toEqual([422, "invalid_name"]);
  });
  it("stops at ten people", async () => {
    for (let i = 0; i < 10; i++) await add(`p${i}`);
    expect(await codeOf(await addMember(local("POST", { name: "p10" })))).toEqual([422, "team_full"]);
    expect((await addMember(local("POST", { name: "p1" }))).status).toBe(200);
  });
});

describe("someone from outside", () => {
  it("cannot reach settings, keys, links or deletion", async () => {
    const { cookie } = await enter(keyOf(await add("سارة"), "سارة"));
    const ask = (method: string, body?: unknown) => outside(method, body, { cookie });
    const params = { params: Promise.resolve({ id: "x-1" }) };
    for (const response of [
      await putAutomation(ask("PUT", {})),
      await putConfig(ask("PUT", {})),
      await telegram(ask("POST", {})),
      await playAlarm(ask("POST", {})),
      await deleteContact(ask("DELETE", {}), params),
      await getTeam(ask("GET")),
      await addMember(ask("POST", { name: "x" })),
      await removeMember(ask("DELETE", { name: "سارة" })),
    ])
      expect(await codeOf(response)).toEqual([403, "owner_only"]);
    expect((await getAutomation(ask("GET"))).status).toBe(200);
  });
  it("is not taken for the owner by naming this machine", async () => {
    expect(
      (await getTeam(outside("GET", undefined, { host: "localhost:3010", origin: "http://localhost:3010" })))
        .status,
    ).toBe(401);
  });
  it("changes nothing through another site's page", async () => {
    const { cookie } = await enter(keyOf(await add("سارة"), "سارة"));
    const foreign = outside("PATCH", { note: "a" }, { cookie, origin: "https://evil.example" });
    expect(await codeOf(await patch(foreign))).toEqual([403, "wrong_origin"]);
    const silent = outside("PATCH", { note: "a" }, { cookie });
    silent.headers.delete("origin");
    expect((await patch(silent)).status).toBe(403);
  });
});

describe("taking a request", () => {
  it("belongs to one person at a time; the owner can free it", async () => {
    const { cookie } = await enter(keyOf(await add("سارة"), "سارة"));
    const sara = (body: unknown) => patch(outside("PATCH", body, { cookie }));
    const owner = (body: unknown) => patch(local("PATCH", body));
    expect(await (await sara({ claim: true })).json()).toMatchObject({ assignee: "سارة", status: "new" });
    expect(await codeOf(await owner({ claim: true }))).toEqual([409, "lead_taken"]);
    expect(await codeOf(await owner({ status: "replied" }))).toEqual([409, "lead_taken"]);
    expect((await owner({ note: "ملاحظة" })).status).toBe(200);
    const today = async (request: Request) => (await (await getToday(request)).json()).items.length;
    expect(await today(local())).toBe(0);
    expect(await today(outside("GET", undefined, { cookie }))).toBe(1);
    expect(await (await owner({ claim: false })).json()).toMatchObject({ assignee: null });
    expect(await (await owner({ status: "replied" })).json()).toMatchObject({ assignee: "owner" });
    expect(await codeOf(await sara({ claim: false }))).toEqual([409, "lead_taken"]);
  });
  it("keeps the key out of every answer but the owner's", async () => {
    const key = keyOf(await add("سارة"), "سارة");
    const { cookie, response } = await enter(key);
    expect(cookie + (await response.text())).not.toContain(key);
    expect(readFileSync(path.join(dir, "data/team.json"), "utf8")).toContain(key);
  });
});

describe("the security log", () => {
  const log = () => readFileSync(path.join(dir, "logs/security.log"), "utf8");
  it("notes entries, refusals and owner changes, and never a key", async () => {
    const key = keyOf(await add("سارة"), "سارة");
    const { cookie } = await enter(key);
    await enter("guess");
    await getTeam(outside("GET", undefined, { cookie }));
    const lines = log()
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Record<string, string>);
    expect(lines.map(({ who, result }) => [who, result])).toEqual([
      ["owner", "done"],
      ["member", "joined"],
      ["unknown", "link_ended"],
      ["سارة", "owner_only"],
    ]);
    expect(log()).not.toContain(key);
    expect(statSync(path.join(dir, "logs/security.log")).mode & 0o777).toBe(0o600);
  });
  it("starts a new file when the old one is large", async () => {
    mkdirSync(path.join(dir, "logs"));
    writeFileSync(path.join(dir, "logs/security.log"), "x".repeat(1_000_001));
    await enter("guess");
    expect(log().split("\n")).toHaveLength(2);
    expect(statSync(path.join(dir, "logs/security.log.1")).size).toBe(1_000_001);
  });
});

it("never saves over a team file it cannot read", async () => {
  writeFileSync(path.join(dir, "data/team.json"), "{broken");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  expect((await addMember(local("POST", { name: "سارة" }))).status).toBe(500);
  expect(readFileSync(path.join(dir, "data/team.json"), "utf8")).toBe("{broken");
  expect((await getLeads(outside())).status).toBe(401);
});

it("refuses a body that is too large", async () => {
  expect(await codeOf(await patch(local("PATCH", { note: "a".repeat(512_001) })))).toEqual([
    413,
    "too_large",
  ]);
});
