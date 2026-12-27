import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import type { Automation } from "@/types";
import { pythonPath, telegramSessionPath, toolDir } from "./paths";
import { readSettings } from "./settings";

const RETRY_MS = 60_000;
const STOP_MS = 5_000;
/** What `main.py --listen` answers when the Telegram sign-in is missing or has ended. */
const NOT_SIGNED_IN = 2;

interface Reader {
  child?: ChildProcess;
  running: boolean;
  stoppedAt: number;
  /** The session file that was refused. A new sign-in changes it. */
  refused: number | null;
}
// Route files are bundled apart, so the one reader is kept on globalThis.
const shared = globalThis as typeof globalThis & { leadHunterReader?: Reader };

const signedInAt = () => (existsSync(telegramSessionPath()) ? statSync(telegramSessionPath()).mtimeMs : null);

export function readerState(): Automation["telegram_reader"] {
  const session = signedInAt();
  if (session === null || shared.leadHunterReader?.refused === session) return "signed_out";
  return shared.leadHunterReader?.running ? "running" : "stopped";
}

/** Keeps one reader alive while this server runs. Python stops when its stdin closes, so also when the server does. */
export function keepReading(now = Date.now()) {
  if (readerState() !== "stopped" || readSettings().handed_over_at || !existsSync(pythonPath())) return;
  if (shared.leadHunterReader && now - shared.leadHunterReader.stoppedAt < RETRY_MS) return;
  const reader: Reader = { running: true, stoppedAt: 0, refused: null };
  shared.leadHunterReader = reader;
  const stop = (code: number | null) => {
    reader.running = false;
    reader.stoppedAt = Date.now();
    if (code === NOT_SIGNED_IN) reader.refused = signedInAt();
  };
  const child = spawn(pythonPath(), ["main.py", "--listen"], {
    cwd: toolDir(),
    stdio: ["pipe", "ignore", "ignore"],
    windowsHide: true,
  });
  reader.child = child;
  child.stdin.on("error", () => undefined);
  child.once("error", () => stop(null));
  child.once("exit", stop);
}

/** Lets the reader finish what it is saving, and ends it if it does not. */
export async function stopReading(): Promise<void> {
  const reader = shared.leadHunterReader;
  if (!reader?.running || !reader.child) return;
  const { child } = reader;
  await new Promise<void>((resolve) => {
    const late = setTimeout(() => child.kill(), STOP_MS);
    child.once("exit", () => {
      clearTimeout(late);
      resolve();
    });
    child.stdin?.end();
  });
}
