// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DAY_MS } from "@/lib/constants";
import type { TaskBoard } from "@/types";
import { addTask, markTask, readBoard, removeTask } from "./tasks";

let dir: string;
const NOON = Date.parse("2026-12-24T12:00:00Z");
const finish = (board: TaskBoard, now = NOON) =>
  board.today.tasks.reduce((_, { id }) => markTask({ id, done: true }, "owner", now), board);

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "lh-"));
  vi.stubEnv("LEAD_HUNTER_DIR", dir);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true });
});

it("starts each day from the plan, with that weekday's content", () => {
  const { today, history } = readBoard(NOON);
  expect(today.date).toBe("2026-12-24");
  expect(today.tasks.at(-1)?.title).toContain("وش أصعب جزء في مشروعك؟");
  expect(today.tasks.every((task) => task.steps.length > 0 && !task.done_at)).toBe(true);
  expect(history).toEqual([]);
  expect(readBoard(Date.parse("2026-12-24T21:30:00Z")).today.date).toBe("2026-12-25");
});

it("closes the day with its last task, and opens it again when one is taken back", () => {
  const closed = finish(readBoard(NOON));
  expect(closed.today.closed_at).toBe(new Date(NOON).toISOString());
  expect(closed.today.tasks[0]?.done_by).toBe("owner");
  const opened = markTask({ id: closed.today.tasks[0]?.id, done: false }, "owner", NOON);
  expect(opened.today.closed_at).toBeNull();
  expect(opened.today.tasks[0]).toMatchObject({ done_at: null, done_by: null });
});

it("moves the day to the history, and carries over only what people added and left", () => {
  finish(readBoard(NOON));
  addTask({ title: "اتفق مع المصمم" }, NOON);
  const { today, history } = readBoard(NOON + DAY_MS);
  expect(history).toMatchObject([{ date: "2026-12-24", closed_at: null }]);
  expect(today.tasks.filter((task) => task.kind === "custom").map((task) => task.title)).toEqual([
    "اتفق مع المصمم",
  ]);
  expect(new Set(today.tasks.map((task) => task.id)).size).toBe(today.tasks.length);
});

it("removes an added task but never one from the plan", () => {
  const count = readBoard(NOON).today.tasks.length;
  const added = addTask({ title: " مهمة " }, NOON).today.tasks.at(-1);
  expect(added?.title).toBe("مهمة");
  expect(removeTask({ id: added?.id }, NOON).today.tasks).toHaveLength(count);
  expect(removeTask({ id: "messages" }, NOON).today.tasks).toHaveLength(count);
});

it("refuses bad input", () => {
  expect(() => addTask({ title: "  " })).toThrow("invalid_task");
  expect(() => addTask({ title: "a".repeat(201) })).toThrow("invalid_task");
  expect(() => markTask({ id: "nope", done: true }, "owner")).toThrow("task_not_found");
  expect(() => markTask({ id: "messages" }, "owner")).toThrow("invalid_body");
});

it("never writes over a history it cannot read", () => {
  mkdirSync(path.join(dir, "data"));
  const file = path.join(dir, "data/tasks.json");
  writeFileSync(file, "{broken");
  expect(() => readBoard()).toThrow();
  expect(readFileSync(file, "utf8")).toBe("{broken");
});
