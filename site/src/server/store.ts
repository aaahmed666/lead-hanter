import { randomUUID } from "node:crypto";
import type { RequestForm } from "@/lib/requestForm";
import { blobStore } from "./blobStore";
import { fileStore } from "./fileStore";
import { ON_NETLIFY } from "./host";
import { remoteStore } from "./remoteStore";

/** More than this waiting means abuse, or a dashboard that is not collecting. */
export const MAX_WAITING = 500;
const PAGE = 50;

export interface InboxItem {
  id: string;
  created_at: string;
  service: string;
  specialty: string;
  university: string;
  text: string;
  contact: string;
}

export interface RequestStore {
  count: () => Promise<number>;
  add: (item: InboxItem) => Promise<void>;
  /** Oldest first. */
  list: (limit: number) => Promise<InboxItem[]>;
  remove: (id: string) => Promise<void>;
}

function store(): RequestStore {
  if (ON_NETLIFY()) return blobStore;
  return process.env.INBOX_URL ? remoteStore : fileStore;
}

/** The university and the deadline go in the text too: the dashboard knows only the universities on its list. */
const toText = ({ details, university, deadline }: RequestForm) =>
  `${details.trim()}\nالجامعة: ${university.trim()}\nالتسليم: ${deadline}`;

/** False when the inbox is full. */
export async function keepItem(item: InboxItem): Promise<boolean> {
  if ((await store().count()) >= MAX_WAITING) return false;
  await store().add(item);
  return true;
}

export function saveRequest(form: RequestForm): Promise<boolean> {
  const now = new Date();
  return keepItem({
    id: `${now.getTime()}-${randomUUID()}`,
    created_at: now.toISOString(),
    service: form.service,
    specialty: form.specialty,
    university: form.university.trim(),
    text: toText(form),
    contact: form.contact.trim(),
  });
}

const FIELDS = ["id", "created_at", "service", "specialty", "university", "text", "contact"] as const;
const MAX_FIELD = 10_000;

/** Null unless every field is there. Extra fields are dropped. */
export function readItem(body: unknown): InboxItem | null {
  const row = body as Record<string, unknown> | null;
  const fits = FIELDS.every((key) => typeof row?.[key] === "string" && row[key].length <= MAX_FIELD);
  if (!row || !fits || !/^[\w-]{1,64}$/.test(row.id as string)) return null;
  return Object.fromEntries(FIELDS.map((key) => [key, row[key]])) as unknown as InboxItem;
}

export const listInbox = () => store().list(PAGE);

/** Called once the dashboard has its own copy, so contacts do not stay on a public server. */
export const deleteRequest = (id: string) => store().remove(id);
