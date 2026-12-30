import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseDocument, stringify } from "yaml";
import type { PhraseList } from "@/types";
import { ApiError } from "./http";
import { localConfigPath } from "./paths";

type Settings = Record<string, unknown>;
type ListChange = { add?: string[]; remove?: string[] };
/** The user's own changes, outside Git, so an update of config.yaml never meets them. `../src/local_config.py` reads and writes the same file: change both together. */
interface LocalConfig {
  lists?: Record<string, ListChange>;
  set?: Settings;
}

const isMap = (value: unknown): value is Settings =>
  typeof value === "object" && value !== null && !Array.isArray(value);
export const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

/** Refuses a file with a mistake in it, since saving over it would lose what the user wrote. */
export function parseSettings(source: string): Settings {
  const doc = parseDocument(source);
  const data: unknown = doc.errors.length ? null : (doc.toJS() ?? {});
  if (!isMap(data)) throw new ApiError(500, "config_invalid");
  return data;
}

export const localSource = () =>
  existsSync(localConfigPath()) ? readFileSync(localConfigPath(), "utf8") : "";

export function parseLocal(source: string): LocalConfig {
  const local = parseSettings(source);
  const { lists = {}, set = {} } = local;
  if (!isMap(lists ?? {}) || !isMap(set ?? {}) || !Object.values(lists ?? {}).every(isMap))
    throw new ApiError(500, "config_invalid");
  return local as LocalConfig;
}

export function merge(base: Settings, local: LocalConfig): Settings {
  const merged = { ...base, ...local.set };
  for (const [name, change] of Object.entries(local.lists ?? {})) {
    const removed = new Set(strings(change.remove));
    const kept = strings(merged[name]).filter((phrase) => !removed.has(phrase));
    merged[name] = [...kept, ...strings(change.add).filter((phrase) => !kept.includes(phrase))];
  }
  return merged;
}

/** Keeps only what differs from config.yaml, so the phrases of a later update still arrive. */
export function withList(
  base: Settings,
  local: LocalConfig,
  list: PhraseList,
  phrases: string[],
): LocalConfig {
  const before = strings({ ...base, ...local.set }[list]);
  const add = phrases.filter((phrase) => !before.includes(phrase));
  const remove = before.filter((phrase) => !phrases.includes(phrase));
  const lists = { ...local.lists, [list]: { add, remove } };
  if (!add.length && !remove.length) delete lists[list];
  return { ...local, lists };
}

/** Returns what was written. */
export function writeLocal({ lists, set }: LocalConfig): string {
  const content = {
    ...(lists && Object.keys(lists).length ? { lists } : {}),
    ...(set && Object.keys(set).length ? { set } : {}),
  };
  if (!Object.keys(content).length) {
    rmSync(localConfigPath(), { force: true });
    return "";
  }
  // Quoted, because Python reads a plain `on` or `yes` as true.
  const source = stringify(content, {
    lineWidth: 0,
    defaultStringType: "QUOTE_DOUBLE",
    defaultKeyType: "PLAIN",
  });
  mkdirSync(path.dirname(localConfigPath()), { recursive: true });
  const temporary = `${localConfigPath()}.tmp`;
  writeFileSync(temporary, source);
  renameSync(temporary, localConfigPath());
  return source;
}
