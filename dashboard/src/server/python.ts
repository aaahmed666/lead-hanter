import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import type { QuickAdd } from "@/types";
import { ApiError } from "./http";
import { pythonPath, toolDir } from "./paths";

const TIMEOUT_MS = 40_000;
const ADD_REFUSALS = ["bad_link", "text_needed", "post_unavailable"];

export interface SiteRequest {
  source: "site";
  id: string;
  text: string;
  contact: string;
  created_at: string;
  service?: string;
  university?: string;
  specialty?: string;
}

type Answer = Record<string, unknown>;

/** Runs `main.py <flag>` with JSON on stdin, so nothing from a request reaches the command line. */
export async function askPython(
  flag: "--add" | "--telegram" | "--alarm",
  input: object,
  refusals: string[],
  failure: string,
): Promise<Answer> {
  if (!existsSync(pythonPath())) throw new ApiError(500, "python_missing");
  const output = await new Promise<string>((resolve, reject) => {
    const child = spawn(pythonPath(), ["main.py", flag], {
      cwd: toolDir(),
      stdio: ["pipe", "pipe", "ignore"],
      timeout: TIMEOUT_MS,
    });
    let text = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => (text += chunk));
    child.stdin.on("error", () => undefined);
    child.once("error", reject);
    child.once("close", () => resolve(text));
    child.stdin.end(JSON.stringify(input));
  }).catch(() => "");
  const answer = parse(output);
  if (typeof answer?.error === "string" && refusals.includes(answer.error))
    throw new ApiError(422, answer.error);
  if (!answer || answer.error) throw new ApiError(500, failure);
  return answer;
}

function parse(output: string): Answer | null {
  try {
    return JSON.parse(output.trim().split("\n").at(-1) ?? "") as Answer | null;
  } catch {
    return null;
  }
}

/** Python alone classifies, redacts and saves. */
export async function addThroughPython(
  request: QuickAdd | SiteRequest,
): Promise<{ result: "added" | "exists"; id: string }> {
  const { result, id } = await askPython("--add", request, ADD_REFUSALS, "add_failed");
  if (typeof id !== "string" || (result !== "added" && result !== "exists"))
    throw new ApiError(500, "add_failed");
  return { result, id };
}
