import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Handoff } from "@/types/handoff";
import { ApiError } from "./http";
import { bundlePath, incomingPath } from "./paths";
import { askPython } from "./python";
import { readSearchRun } from "./searchRun";
import { readSettings, writeSettings } from "./settings";
import { stopBot } from "./telegramBot";
import { stopReading } from "./telegramReader";

const MAX_FILE = 100_000_000;
const REFUSALS = ["handoff_invalid", "handoff_old", "handoff_active"];

export const readHandoff = (): Handoff => ({ handed_over_at: readSettings().handed_over_at });

function assertIdle() {
  if (readSearchRun().running) throw new ApiError(409, "search_running");
}

/** Stops the work here first, then packs it, so nothing is saved after the file is made. */
export async function giveWork(now = new Date()): Promise<Handoff> {
  if (readSettings().handed_over_at) throw new ApiError(409, "handed_over");
  assertIdle();
  const at = now.toISOString();
  writeSettings({ handed_over_at: at });
  try {
    await Promise.all([stopReading(), stopBot()]);
    await askPython("--handoff", { step: "export", at }, REFUSALS, "handoff_failed");
  } catch (error) {
    writeSettings({ handed_over_at: null });
    throw error;
  }
  return readHandoff();
}

/** The other machine is gone, or never took the file: go on here with what is here. */
export function resumeWork(): Handoff {
  writeSettings({ handed_over_at: null });
  return readHandoff();
}

/** Python checks the file, keeps a copy of what was here, then replaces it. */
export async function takeWork(request: Request): Promise<Handoff> {
  assertIdle();
  if (request.headers.get("content-type") !== "application/zip") throw new ApiError(415, "handoff_invalid");
  if (Number(request.headers.get("content-length")) > MAX_FILE) throw new ApiError(413, "handoff_invalid");
  const file = Buffer.from(await request.arrayBuffer());
  if (!file.length || file.length > MAX_FILE) throw new ApiError(422, "handoff_invalid");
  writeFileSync(incomingPath(), file, { mode: 0o600 });
  try {
    await Promise.all([stopReading(), stopBot()]);
    await askPython("--handoff", { step: "import" }, REFUSALS, "handoff_failed");
  } finally {
    rmSync(incomingPath(), { force: true });
  }
  return readHandoff();
}

/** The file for the other machine. It holds students' requests, so only the owner gets it. */
export function bundleFile(): Response {
  if (!readSettings().handed_over_at || !existsSync(bundlePath())) throw new ApiError(404, "handoff_missing");
  const name = `lead-hunter-${readSettings().handed_over_at?.slice(0, 16).replace(":", "-")}.zip`;
  return new Response(readFileSync(bundlePath()), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
