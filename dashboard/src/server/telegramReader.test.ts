// @vitest-environment node
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keepReading, readerState } from "./telegramReader";

let dir: string;
const file = (name: string) => path.join(dir, name);
const fakePython = (script: string) => {
  mkdirSync(file(".venv/bin"), { recursive: true });
  writeFileSync(file(".venv/bin/python"), `#!/bin/sh\n${script}\n`);
  chmodSync(file(".venv/bin/python"), 0o755);
};
const signIn = () => writeFileSync(file("data/telegram.session"), "");
const runs = () =>
  existsSync(file("runs")) ? readFileSync(file("runs"), "utf8").split("\n").filter(Boolean) : [];

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "lh-"));
  mkdirSync(file("data"));
  vi.stubEnv("LEAD_HUNTER_DIR", dir);
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete (globalThis as { leadHunterWorkers?: unknown }).leadHunterWorkers;
  rmSync(dir, { recursive: true });
});

it("does nothing before the sign-in", () => {
  fakePython("echo run >> runs");
  keepReading();
  expect(readerState()).toBe("signed_out");
});

it("runs one reader, and starts another a minute after it stops", async () => {
  fakePython('echo "$@" >> runs; while [ ! -f end ]; do sleep 0.05; done');
  signIn();
  keepReading();
  keepReading();
  expect(readerState()).toBe("running");
  await vi.waitFor(() => expect(runs()).toEqual(["main.py --listen"]));
  writeFileSync(file("end"), "");
  await vi.waitFor(() => expect(readerState()).toBe("stopped"));
  keepReading();
  expect(readerState()).toBe("stopped");
  keepReading(Date.now() + 60_000);
  await vi.waitFor(() => expect(runs()).toHaveLength(2));
  await vi.waitFor(() => expect(readerState()).toBe("stopped"));
});

it("waits for a new sign-in when Telegram refuses the old one", async () => {
  fakePython("echo run >> runs; exit 2");
  signIn();
  keepReading();
  await vi.waitFor(() => expect(readerState()).toBe("signed_out"));
  keepReading(Date.now() + 3_600_000);
  expect(runs()).toHaveLength(1);
  utimesSync(file("data/telegram.session"), new Date(), new Date(Date.now() + 5_000));
  expect(readerState()).toBe("stopped");
});
