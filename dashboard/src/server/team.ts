import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DAY_MS } from "@/lib/constants";
import { isMemberName, OWNER } from "@/lib/team";
import type { Team, Viewer } from "@/types";
import { ApiError } from "./errors";
import { sharePath, teamPath } from "./paths";

/** `key` opens the dashboard from outside. It stays readable, because the link changes and is copied again. */
interface Member {
  name: string;
  key: string;
}

export const SESSION_COOKIE = "__Host-lh-session";
export const SESSION_DAYS = 14;
const MAX_MEMBERS = 10;
const KEY_BYTES = 24;
const TRIES = 10;
const TRIES_WINDOW_MS = 15 * 60_000;
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;

const tries = new Map<string, number[]>();

/** A file that cannot be read is an error: saving over it would erase everyone. */
function loadMembers(): Member[] {
  if (!existsSync(teamPath())) return [];
  const { members } = JSON.parse(readFileSync(teamPath(), "utf8")) as { members?: Member[] };
  return Array.isArray(members) ? members : [];
}

/** For checking who is there: with a broken file nobody from outside gets in. */
function readMembers(): Member[] {
  try {
    return loadMembers();
  } catch {
    return [];
  }
}

function writeMembers(members: Member[]) {
  mkdirSync(path.dirname(teamPath()), { recursive: true });
  const temporary = `${teamPath()}.tmp`;
  writeFileSync(temporary, JSON.stringify({ members }, null, 2), { mode: 0o600 });
  renameSync(temporary, teamPath());
}

/** The address `pnpm share` has open now, or null. */
function shareUrl(): string | null {
  try {
    const { url } = JSON.parse(readFileSync(sharePath(), "utf8")) as { url?: string };
    return url && URL.canParse(url) ? new URL(url).origin : null;
  } catch {
    return null;
  }
}

/** For the owner only: each link lets its holder in. */
export function readTeam(): Team {
  const url = shareUrl();
  return { members: readMembers().map(({ name, key }) => ({ name, link: url && `${url}/today#${key}` })) };
}

/** Adds a member, or gives one a new link, which also ends the old one and their open sessions. */
export function saveMember(name: unknown): Team {
  const clean = typeof name === "string" ? name.trim() : "";
  if (!isMemberName(clean)) throw new ApiError(422, "invalid_name");
  const members = loadMembers();
  const member = { name: clean, key: randomBytes(KEY_BYTES).toString("base64url") };
  const isKnown = members.some((one) => one.name === clean);
  if (!isKnown && members.length >= MAX_MEMBERS) throw new ApiError(422, "team_full");
  writeMembers(isKnown ? members.map((one) => (one.name === clean ? member : one)) : [...members, member]);
  return readTeam();
}

/** Their sessions end at once, because each is signed with the key that goes with them. */
export function removeMember(name: unknown): Team {
  writeMembers(loadMembers().filter((member) => member.name !== name));
  return readTeam();
}

const digest = (text: string) => createHash("sha256").update(text).digest();
const isSame = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

const sign = (member: Member, expires: string) =>
  createHmac("sha256", member.key).update(`${member.name}|${expires}`).digest("base64url");

/** Cloudflare writes the address itself, so a sender cannot make one up. */
function countTry(headers: Headers, now: number) {
  const key = headers.get("cf-connecting-ip") ?? "local";
  const recent = (tries.get(key) ?? []).filter((time) => now - time < TRIES_WINDOW_MS);
  if (recent.length >= TRIES) throw new ApiError(429, "too_many_tries");
  if (tries.size > 10_000) tries.clear();
  tries.set(key, [...recent, now]);
}

/** Trades the key in a member's link for a session. */
export function join(headers: Headers, { key }: Record<string, unknown>, now = Date.now()): string {
  countTry(headers, now);
  const member = typeof key === "string" && readMembers().find((one) => isSame(key, one.key));
  if (!member) throw new ApiError(401, "link_ended");
  const expires = String(now + SESSION_DAYS * DAY_MS);
  return [Buffer.from(member.name).toString("base64url"), expires, sign(member, expires)].join(".");
}

function memberOf(headers: Headers, now: number): string | null {
  const cookie = headers.get("cookie")?.split("; ");
  const token = cookie?.find((part) => part.startsWith(`${SESSION_COOKIE}=`))?.split("=")[1] ?? "";
  const [encoded = "", expires = "", signature = ""] = token.split(".");
  const name = Buffer.from(encoded, "base64url").toString();
  const member = readMembers().find((one) => one.name === name);
  if (!member || !(Number(expires) > now) || !isSame(signature, sign(member, expires))) return null;
  return member.name;
}

/** A request typed at this machine, and not one that Cloudflare carried here. */
const isLocal = (headers: Headers) =>
  LOCAL_HOST.test(headers.get("host") ?? "") && !headers.has("cf-ray") && !headers.has("cf-connecting-ip");

/** Whoever sits at this machine is the owner. Everyone else needs their own link. Null means nobody known. */
export function viewerOf(headers: Headers, now = Date.now()): Viewer | null {
  const owner = isLocal(headers);
  const name = owner ? OWNER : memberOf(headers, now);
  return name === null ? null : { name, owner, team: readMembers().length > 0 };
}

/** Refuses another site's page, whoever is looking. A change from outside must say which page sent it. */
export function assertSameSite(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const isRead = request.method === "GET" || request.method === "HEAD";
  if (origin === null && (isRead || isLocal(request.headers))) return;
  if (origin === null || !URL.canParse(origin) || new URL(origin).host !== host)
    throw new ApiError(403, "wrong_origin");
}
