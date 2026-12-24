import { createHash, timingSafeEqual } from "node:crypto";
import { ON_NETLIFY } from "./host";

const HOUR_MS = 3_600_000;
export const PER_HOUR = 5;
const MIN_TOKEN = 32;
const MAX_TRACKED = 10_000;

const attempts = new Map<string, number[]>();
const digest = (text: string) => createHash("sha256").update(text).digest();

/** Null when the visitor cannot be told apart from others: counting them together would lock everyone out. */
function visitorAddress(request: Request): string | null {
  if (ON_NETLIFY()) return request.headers.get("x-nf-client-connection-ip");
  // Render's front door writes this one over whatever the sender put there.
  if (process.env.RENDER) return request.headers.get("cf-connecting-ip");
  // The last entry is the one our own proxy added; the earlier ones can be made up by the sender.
  return request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "unknown";
}

/** Counts by a hash of the address, in memory only: no address is written anywhere. */
export function isAllowed(request: Request, now = Date.now()): boolean {
  const address = visitorAddress(request);
  if (address === null) return true;
  const key = digest(address).toString("hex");
  const recent = (attempts.get(key) ?? []).filter((time) => now - time < HOUR_MS);
  if (recent.length >= PER_HOUR) return false;
  if (attempts.size >= MAX_TRACKED) attempts.clear();
  attempts.set(key, [...recent, now]);
  return true;
}

/** Another site's page cannot send the form for a visitor. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && URL.canParse(origin) && new URL(origin).host === request.headers.get("host");
}

/** Closed until the owner sets a long token. Hashing first makes both sides the same length. */
export function hasToken(request: Request): boolean {
  const expected = process.env.SITE_TOKEN ?? "";
  if (expected.length < MIN_TOKEN) return false;
  return timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${expected}`));
}
