// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DELETE, GET } from "@/app/api/inbox/route";
import { POST } from "@/app/api/requests/route";
import { isAllowed, PER_HOUR } from "./guard";

const TOKEN = "test-token-test-token-test-token-1";
const FORM = {
  service: "project",
  specialty: "is",
  university: "جامعة جدة",
  deadline: "أقل من شهر",
  details: "أحتاج خطة لمشروع نظام مخزون",
  contact: "0551234567",
  consent: true,
  website: "",
};
let dir: string;
let visitor = 0;

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request("https://site.example/api/requests", {
      method: "POST",
      headers: {
        host: "site.example",
        origin: "https://site.example",
        "x-forwarded-for": `10.0.0.${visitor}`,
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const inbox = (method = "GET", token = TOKEN, body?: unknown) =>
  new Request("https://site.example/api/inbox", {
    method,
    headers: { authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const items = async () => (await GET(inbox()).json()).items;

beforeEach(() => {
  visitor += 1;
  dir = mkdtempSync(path.join(tmpdir(), "site-"));
  vi.stubEnv("SITE_DB", path.join(dir, "requests.db"));
  vi.stubEnv("SITE_TOKEN", TOKEN);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true });
});

it("saves a request, hands it to the owner, then forgets it", async () => {
  expect((await post(FORM)).status).toBe(201);
  const [item] = await items();
  expect(item).toMatchObject({
    service: "project",
    specialty: "is",
    university: "جامعة جدة",
    contact: "0551234567",
  });
  expect(item.text).toContain("أحتاج خطة");
  expect(item.text).toContain("أقل من شهر");
  expect((await DELETE(inbox("DELETE", TOKEN, { id: item.id }))).status).toBe(200);
  expect(await items()).toEqual([]);
});

it("keeps the inbox closed without the exact token, or when none is set", async () => {
  await post(FORM);
  expect(GET(inbox("GET", "wrong")).status).toBe(401);
  expect((await DELETE(inbox("DELETE", "wrong", { id: "x" }))).status).toBe(401);
  vi.stubEnv("SITE_TOKEN", "");
  expect(GET(inbox("GET", "")).status).toBe(401);
  vi.stubEnv("SITE_TOKEN", "short");
  expect(GET(inbox("GET", "short")).status).toBe(401);
});

it("saves nothing that is incomplete, oversized, from another site, or sent by a robot", async () => {
  expect((await post({ ...FORM, consent: false })).status).toBe(422);
  expect((await post("not json")).status).toBe(422);
  expect((await post("null")).status).toBe(422);
  expect((await post("a".repeat(20_001))).status).toBe(413);
  expect((await post(FORM, { origin: "https://evil.example" })).status).toBe(403);
  expect((await post({ ...FORM, website: "spam" })).status).toBe(201);
  expect(await items()).toEqual([]);
});

it("limits one address, whatever it puts before the proxy's own entry", async () => {
  for (let i = 0; i < PER_HOUR; i++)
    expect((await post(FORM, { "x-forwarded-for": `${i}.1.1.1, 9.9.9.9` })).status).toBe(201);
  expect((await post(FORM, { "x-forwarded-for": "8.8.8.8, 9.9.9.9" })).status).toBe(429);
  const later = new Request("https://site.example", { headers: { "x-forwarded-for": "9.9.9.9" } });
  expect(isAllowed(later, Date.now() + 3_600_001)).toBe(true);
});
