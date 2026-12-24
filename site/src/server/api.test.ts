// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setEnvironmentContext } from "@netlify/blobs";
import { BlobsServer } from "@netlify/blobs/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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
        "x-nf-client-connection-ip": `10.0.0.${visitor}`,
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
const items = async () => (await (await GET(inbox())).json()).items;

/** Netlify's own local server for its store, so the real client and its real requests are tested. */
let blobs: BlobsServer;
let blobsDir: string;
beforeAll(async () => {
  blobsDir = mkdtempSync(path.join(tmpdir(), "blobs-"));
  blobs = new BlobsServer({ directory: blobsDir, token: "local" });
  const { port } = await blobs.start();
  const edgeURL = `http://127.0.0.1:${port}`;
  setEnvironmentContext({ edgeURL, uncachedEdgeURL: edgeURL, token: "local", siteID: "site-1" });
});
afterAll(async () => {
  await blobs.stop();
  rmSync(blobsDir, { recursive: true });
});
const useHost = (host: string) => vi.stubEnv("SITE_HOST", host);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  visitor += 1;
  dir = mkdtempSync(path.join(tmpdir(), "site-"));
  vi.stubEnv("SITE_DB", path.join(dir, "requests.db"));
  vi.stubEnv("SITE_TOKEN", TOKEN);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true });
});

describe.each(["own", "netlify"])("on %s", (host) => {
  beforeEach(() => useHost(host));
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
    expect((await GET(inbox("GET", "wrong"))).status).toBe(401);
    expect((await DELETE(inbox("DELETE", "wrong", { id: "x" }))).status).toBe(401);
    vi.stubEnv("SITE_TOKEN", "");
    expect((await GET(inbox("GET", ""))).status).toBe(401);
    vi.stubEnv("SITE_TOKEN", "short");
    expect((await GET(inbox("GET", "short"))).status).toBe(401);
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

  it("hands over the oldest first", async () => {
    for (const [index, details] of ["الطلب الأول هنا", "الطلب الثاني هنا", "الطلب الثالث هنا"].entries()) {
      vi.setSystemTime(Date.UTC(2026, 11, 24, 10, index));
      expect((await post({ ...FORM, details })).status).toBe(201);
    }
    const texts = (await items()).map(({ text }: { text: string }) => text.split("\n")[0]);
    expect(texts).toEqual(["الطلب الأول هنا", "الطلب الثاني هنا", "الطلب الثالث هنا"]);
    for (const { id } of await items()) await DELETE(inbox("DELETE", TOKEN, { id }));
    expect(await items()).toEqual([]);
  });
});

it("on Netlify, counts by the address Netlify gives, and locks nobody out without it", async () => {
  useHost("netlify");
  const from = (headers: Record<string, string>) => new Request("https://site.example", { headers });
  const known = { "x-nf-client-connection-ip": "7.7.7.7", "x-forwarded-for": "1.1.1.1" };
  for (let i = 0; i < PER_HOUR; i++) expect(isAllowed(from(known))).toBe(true);
  expect(isAllowed(from(known))).toBe(false);
  for (let i = 0; i <= PER_HOUR; i++) expect(isAllowed(from({ "x-forwarded-for": "2.2.2.2" }))).toBe(true);
});

it("limits one address, whatever it puts before the proxy's own entry", async () => {
  for (let i = 0; i < PER_HOUR; i++)
    expect((await post(FORM, { "x-forwarded-for": `${i}.1.1.1, 9.9.9.9` })).status).toBe(201);
  expect((await post(FORM, { "x-forwarded-for": "8.8.8.8, 9.9.9.9" })).status).toBe(429);
  const later = new Request("https://site.example", { headers: { "x-forwarded-for": "9.9.9.9" } });
  expect(isAllowed(later, Date.now() + 3_600_001)).toBe(true);
});
