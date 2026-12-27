// @vitest-environment node
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as getFile } from "@/app/api/handoff/file/route";
import { DELETE as resume, GET as getState, POST as give, PUT as take } from "@/app/api/handoff/route";
import { POST as addTask } from "@/app/api/tasks/route";
import { isSearchDue } from "./scheduler";
import { startSearchRun } from "./searchRun";
import { readSettings, writeSettings } from "./settings";
import { keepReading, readerState } from "./telegramReader";

let dir: string;
const file = (name: string) => path.join(dir, name);
const request = (
  method = "GET",
  headers: Record<string, string> = {},
  body?: BodyInit,
  url = "/api/handoff",
) =>
  new Request(`http://localhost:3010${url}`, {
    method,
    headers: { host: "localhost:3010", ...headers },
    body,
  });
const zip = { "content-type": "application/zip" };
const fakePython = (script: string) => {
  mkdirSync(file(".venv/bin"), { recursive: true });
  writeFileSync(file(".venv/bin/python"), `#!/bin/sh\n${script}\n`);
  chmodSync(file(".venv/bin/python"), 0o755);
};
const DONE = `echo '{"done": true}'`;
const codeOf = async (response: Response) => [response.status, (await response.json()).code];

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "lh-"));
  mkdirSync(file("data"));
  vi.stubEnv("LEAD_HUNTER_DIR", dir);
  writeSettings({ auto_search: true, every_hours: 0 });
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete (globalThis as { leadHunterWorkers?: unknown }).leadHunterWorkers;
  rmSync(dir, { recursive: true });
});

it("stops the reader, the search and every change here, then goes on again", async () => {
  fakePython(
    `[ "$2" = "--listen" ] && { cat > /dev/null; echo stopped > reader; exit 0; }; cat > input; ${DONE}`,
  );
  writeFileSync(file("data/telegram.session"), "");
  keepReading();
  expect(readerState()).toBe("running");
  expect(isSearchDue(Date.now())).toBe(true);
  const { handed_over_at } = await (await give(request("POST"))).json();
  expect(existsSync(file("reader"))).toBe(true);
  expect(JSON.parse(readFileSync(file("input"), "utf8"))).toEqual({ step: "export", at: handed_over_at });
  expect(isSearchDue(Date.now())).toBe(false);
  expect(() => startSearchRun()).toThrow("handed_over");
  keepReading(Date.now() + 3_600_000);
  expect(readerState()).toBe("stopped");
  const task = request("POST", { "content-type": "application/json" }, '{"title":"a"}', "/api/tasks");
  expect(await codeOf(await addTask(task))).toEqual([409, "handed_over"]);
  expect(await codeOf(await give(request("POST")))).toEqual([409, "handed_over"]);
  expect(await (await resume(request("DELETE"))).json()).toEqual({ handed_over_at: null });
  expect(readSettings().auto_search).toBe(true);
});

it("goes on here when the file could not be made", async () => {
  fakePython("exit 1");
  expect(await codeOf(await give(request("POST")))).toEqual([500, "handoff_failed"]);
  expect(await (await getState(request())).json()).toEqual({ handed_over_at: null });
});

it("hands the file to Python, explains a refusal, and leaves no copy", async () => {
  fakePython(`cat data/incoming.zip > seen; cat > /dev/null; echo '{"error": "handoff_old"}'`);
  expect(await codeOf(await take(request("PUT", zip, "PK file")))).toEqual([422, "handoff_old"]);
  expect(readFileSync(file("seen"), "utf8")).toBe("PK file");
  expect(existsSync(file("data/incoming.zip"))).toBe(false);
  expect((await take(request("PUT", { "content-type": "text/plain" }, "x"))).status).toBe(415);
  expect((await take(request("PUT", { ...zip, "content-length": "100000001" }, "x"))).status).toBe(413);
});

it("gives the file to the owner alone, and only after the work was moved", async () => {
  fakePython(DONE);
  expect((await getFile(request())).status).toBe(404);
  writeFileSync(file("data/handoff.zip"), "PK");
  writeSettings({ handed_over_at: "2026-12-27T10:20:00.000Z" });
  const response = await getFile(request());
  expect(await response.text()).toBe("PK");
  expect(response.headers.get("content-disposition")).toContain("lead-hunter-2026-12-27T10-20.zip");
  expect((await getFile(request("GET", { "cf-ray": "1" }))).status).toBe(401);
});
