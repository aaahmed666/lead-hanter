import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import type { SearchRun } from "@/types";
import { ApiError } from "./http";
import { listLeads } from "./leadsRepo";
import { pythonPath, toolDir } from "./paths";
import { readSettings } from "./settings";

const IDLE: SearchRun = { running: false, started_at: null, finished_at: null, ok: null, added: 0 };

// Route files are bundled apart, so the one run is kept on globalThis and not in this module.
const shared = globalThis as typeof globalThis & { leadHunterRun?: SearchRun };

export const readSearchRun = (): SearchRun => shared.leadHunterRun ?? IDLE;

/** Starts `main.py --interactive`, for every platform or for one `agent` that `parseAgent` accepted. */
export function startSearchRun(agent?: string): SearchRun {
  if (readSearchRun().running) throw new ApiError(409, "search_running");
  if (!existsSync(pythonPath())) throw new ApiError(500, "python_missing");
  if (readSettings().handed_over_at) throw new ApiError(409, "handed_over");
  const before = listLeads().length;
  const run: SearchRun = { ...IDLE, running: true, started_at: new Date().toISOString() };
  shared.leadHunterRun = run;

  const finish = (ok: boolean) => {
    if (shared.leadHunterRun !== run) return;
    shared.leadHunterRun = {
      ...run,
      running: false,
      finished_at: new Date().toISOString(),
      ok,
      added: Math.max(0, listLeads().length - before),
    };
  };
  const child = spawn(pythonPath(), ["main.py", "--interactive", ...(agent ? ["--agent", agent] : [])], {
    cwd: toolDir(),
    stdio: "ignore",
    windowsHide: true,
  });
  child.once("error", () => finish(false));
  child.once("exit", (code) => finish(code === 0));
  return run;
}
