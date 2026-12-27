import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import { auditPath } from "./paths";

const MAX_BYTES = 1_000_000;

/** One line per refusal, entry or owner change. Never a key, a cookie, an address or what was sent. */
export function audit(request: Request, who: string, result: string) {
  const line = {
    at: new Date().toISOString(),
    who,
    call: request.method,
    path: new URL(request.url).pathname,
  };
  try {
    mkdirSync(path.dirname(auditPath()), { recursive: true, mode: 0o700 });
    // One older file is kept, so strangers cannot fill the disk.
    if ((statSync(auditPath(), { throwIfNoEntry: false })?.size ?? 0) > MAX_BYTES)
      renameSync(auditPath(), `${auditPath()}.1`);
    appendFileSync(auditPath(), `${JSON.stringify({ ...line, result })}\n`, { mode: 0o600 });
  } catch (error) {
    console.error("the security log was not written:", error);
  }
}
