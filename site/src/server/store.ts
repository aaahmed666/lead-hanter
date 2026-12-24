import { randomUUID } from "node:crypto";
import type { RequestForm } from "@/lib/requestForm";
import { blobStore } from "./blobStore";
import { fileStore } from "./fileStore";
import { ON_NETLIFY } from "./host";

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

const store = () => (ON_NETLIFY() ? blobStore : fileStore);

/** The university and the deadline go in the text too: the dashboard knows only the universities on its list. */
const toText = ({ details, university, deadline }: RequestForm) =>
  `${details.trim()}\nالجامعة: ${university.trim()}\nالتسليم: ${deadline}`;

/** False when the inbox is full. */
export async function saveRequest(form: RequestForm): Promise<boolean> {
  if ((await store().count()) >= MAX_WAITING) return false;
  const now = new Date();
  await store().add({
    id: `${now.getTime()}-${randomUUID()}`,
    created_at: now.toISOString(),
    service: form.service,
    specialty: form.specialty,
    university: form.university.trim(),
    text: toText(form),
    contact: form.contact.trim(),
  });
  return true;
}

export const listInbox = () => store().list(PAGE);

/** Called once the dashboard has its own copy, so contacts do not stay on a public server. */
export const deleteRequest = (id: string) => store().remove(id);
