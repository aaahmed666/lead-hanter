import type { Lead } from "@/types";

/** The person at this machine. Saved on the leads they take, so no member may be called this. */
export const OWNER = "owner";

export const isMemberName = (name: string) =>
  /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,29}$/u.test(name) && name.toLowerCase() !== OWNER;

export const isTakenByOther = (lead: Pick<Lead, "assignee">, me: string) =>
  lead.assignee !== null && lead.assignee !== me;
