import type { Lead } from "@/types";
import { DAY_MS } from "./constants";

/** An unknown post date never counts as recent. */
export const publishedMs = (lead: Lead) => (lead.published_at ? Date.parse(lead.published_at) : 0);

const UNKNOWN_AGE_DAYS = 45;
const DAYS_PER_POINT = 5;

/** Days since the student wrote. What the user added by hand was read that day. */
export function ageInDays(lead: Lead, now: number): number {
  const iso = lead.published_at ?? (lead.query === "manual" ? lead.collected_at : null);
  return iso ? Math.max(0, now - Date.parse(iso)) / DAY_MS : UNKNOWN_AGE_DAYS;
}

/** The clearness score from Python, minus a point for every five days: a clear request beats a newer vague one. */
export const priorityOf = (lead: Lead, now: number) => lead.score - ageInDays(lead, now) / DAYS_PER_POINT;

export const byPriority = (now: number) => (a: Lead, b: Lead) =>
  priorityOf(b, now) - priorityOf(a, now) || publishedMs(b) - publishedMs(a);
