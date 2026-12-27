import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import type { WorkerState } from "@/types";
import { pythonPath, toolDir } from "./paths";
import { readSettings } from "./settings";

const RETRY_MS = 60_000;
const STOP_MS = 5_000;
/** What Python answers when its sign-in or token is missing or refused. */
const NOT_SIGNED_IN = 2;

interface Running {
  child?: ChildProcess;
  running: boolean;
  stoppedAt: number;
  /** The credentials that were refused, by the date of their file. New ones change it. */
  refused: number | null;
}
// Route files are bundled apart, so the one process of each kind is kept on globalThis.
const shared = globalThis as typeof globalThis & { leadHunterWorkers?: Record<string, Running | undefined> };
const workers = () => (shared.leadHunterWorkers ??= {});

export const fileDate = (path: string) => (existsSync(path) ? statSync(path).mtimeMs : null);

/** One Python process that lives as long as this server. It stops when its stdin closes, so also when the server does. */
export function createWorker(flag: "--listen" | "--bot", credentials: () => number | null) {
  const state = (): WorkerState => {
    const signedIn = credentials();
    const worker = workers()[flag];
    if (signedIn === null || worker?.refused === signedIn) return "signed_out";
    return worker?.running ? "running" : "stopped";
  };

  const keep = (now = Date.now()) => {
    if (state() !== "stopped" || readSettings().handed_over_at || !existsSync(pythonPath())) return;
    const last = workers()[flag];
    if (last && now - last.stoppedAt < RETRY_MS) return;
    const worker: Running = { running: true, stoppedAt: 0, refused: null };
    workers()[flag] = worker;
    const stopped = (code: number | null) => {
      worker.running = false;
      worker.stoppedAt = Date.now();
      if (code === NOT_SIGNED_IN) worker.refused = credentials();
    };
    const child = spawn(pythonPath(), ["main.py", flag], {
      cwd: toolDir(),
      stdio: ["pipe", "ignore", "ignore"],
      windowsHide: true,
    });
    worker.child = child;
    child.stdin.on("error", () => undefined);
    child.once("error", () => stopped(null));
    child.once("exit", stopped);
  };

  /** Lets it finish what it is saving, and ends it if it does not. */
  const stop = async (): Promise<void> => {
    const worker = workers()[flag];
    if (!worker?.running || !worker.child) return;
    const { child } = worker;
    await new Promise<void>((resolve) => {
      const late = setTimeout(() => child.kill(), STOP_MS);
      child.once("exit", () => {
        clearTimeout(late);
        resolve();
      });
      child.stdin?.end();
    });
  };
  return { state, keep, stop };
}
