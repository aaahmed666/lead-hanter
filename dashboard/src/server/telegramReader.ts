import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import type { Automation } from "@/types";
import { pythonPath, telegramSessionPath, toolDir } from "./paths";

const RETRY_MS = 60_000;
/** What `main.py --listen` answers when the Telegram sign-in is missing or has ended. */
const NOT_SIGNED_IN = 2;

interface Reader {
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

/** Keeps one reader alive while this server runs. Python stops by itself when the server does. */
export function keepReading(now = Date.now()) {
  if (readerState() !== "stopped" || !existsSync(pythonPath())) return;
  if (shared.leadHunterReader && now - shared.leadHunterReader.stoppedAt < RETRY_MS) return;
  const reader: Reader = { running: true, stoppedAt: 0, refused: null };
  shared.leadHunterReader = reader;
  const stop = (code: number | null) => {
    reader.running = false;
    reader.stoppedAt = Date.now();
    if (code === NOT_SIGNED_IN) reader.refused = signedInAt();
  };
  const child = spawn(pythonPath(), ["main.py", "--listen"], { cwd: toolDir(), stdio: "ignore" });
  child.once("error", () => stop(null));
  child.once("exit", stop);
}
