import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { LIMITS, TASK_HISTORY_DAYS } from "@/lib/constants";
import { planFor } from "@/lib/dailyPlan";
import type { DailyTask, TaskBoard, TaskDay } from "@/types";
import { ApiError } from "./errors";
import { tasksPath } from "./paths";

/** The team works by Saudi time, whatever the machine is set to. */
const dayOf = (now: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", dateStyle: "short" }).format(now);

function readDays(): TaskDay[] {
  let text: string;
  try {
    text = readFileSync(tasksPath(), "utf8");
  } catch {
    return [];
  }
  // A broken file is an error, never an empty list: the next save would erase the history.
  return (JSON.parse(text) as { days: TaskDay[] }).days;
}

function writeDays(days: TaskDay[]) {
  mkdirSync(path.dirname(tasksPath()), { recursive: true });
  const temporary = `${tasksPath()}.tmp`;
  writeFileSync(temporary, JSON.stringify({ days }, null, 2));
  renameSync(temporary, tasksPath());
}

/** Newest first. A new day starts from the plan, with the tasks people added and did not finish. */
function openToday(now: number): [TaskDay, ...TaskDay[]] {
  const days = readDays();
  const date = dayOf(now);
  const last = days[0];
  if (last?.date === date) return [last, ...days.slice(1)];
  const planned: DailyTask[] = planFor(date).map((task) => ({ ...task, done_at: null, done_by: null }));
  const waiting = last?.tasks.filter((task) => task.kind === "custom" && !task.done_at) ?? [];
  const today: TaskDay = { date, closed_at: null, tasks: [...planned, ...waiting] };
  writeDays([today, ...days]);
  return [today, ...days];
}

const toBoard = ([today, ...earlier]: [TaskDay, ...TaskDay[]]): TaskBoard => ({
  today,
  history: earlier.slice(0, TASK_HISTORY_DAYS),
});

export const readBoard = (now = Date.now()): TaskBoard => toBoard(openToday(now));

function changeToday(now: number, change: (tasks: DailyTask[]) => DailyTask[]): TaskBoard {
  const [today, ...earlier] = openToday(now);
  const tasks = change(today.tasks);
  const finished = tasks.length > 0 && tasks.every((task) => task.done_at);
  const closed_at = finished ? (today.closed_at ?? new Date(now).toISOString()) : null;
  const days: [TaskDay, ...TaskDay[]] = [{ ...today, tasks, closed_at }, ...earlier];
  writeDays(days);
  return toBoard(days);
}

/** The last task done closes the day; taking one back opens it again. */
export function markTask({ id, done }: Record<string, unknown>, by: string, now = Date.now()): TaskBoard {
  if (typeof done !== "boolean") throw new ApiError(422, "invalid_body");
  return changeToday(now, (tasks) => {
    if (!tasks.some((task) => task.id === id)) throw new ApiError(404, "task_not_found");
    const state = { done_at: done ? new Date(now).toISOString() : null, done_by: done ? by : null };
    return tasks.map((task) => (task.id === id ? { ...task, ...state } : task));
  });
}

export function addTask({ title }: Record<string, unknown>, now = Date.now()): TaskBoard {
  const clean = typeof title === "string" ? title.trim() : "";
  if (!clean || clean.length > LIMITS.TASK) throw new ApiError(422, "invalid_task");
  const task: DailyTask = {
    id: randomUUID(),
    kind: "custom",
    title: clean,
    steps: [],
    done_at: null,
    done_by: null,
  };
  return changeToday(now, (tasks) => {
    if (tasks.length >= LIMITS.TASKS) throw new ApiError(422, "tasks_full");
    return [...tasks, task];
  });
}

/** Only what a person added. The plan comes back every day anyway. */
export const removeTask = ({ id }: Record<string, unknown>, now = Date.now()): TaskBoard =>
  changeToday(now, (tasks) => tasks.filter((task) => task.id !== id || task.kind !== "custom"));
