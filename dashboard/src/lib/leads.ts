import {
  SERVICES,
  STAGES,
  type AgeFilter,
  type AssigneeFilter,
  type CountryFilter,
  type Lead,
  type LeadFilters,
  type LeadKind,
  type LeadSort,
  type LeadsPage,
  type LeadView,
  type Service,
  type Stage,
} from "@/types";
import { normalizeArabic } from "./arabic";
import { DAY_MS, PAGE_SIZE } from "./constants";
import { byPriority, publishedMs } from "./rank";
import { isTakenByOther, OWNER } from "./team";

export const LEAD_VIEWS: LeadView[] = ["todo", "good", "replied", "rejected", "all"];
export const LEAD_KINDS: LeadKind[] = ["request", "mention", "club", "all"];
export const PLATFORMS = [
  "x",
  "facebook",
  "instagram",
  "youtube",
  "tiktok",
  "telegram",
  "linkedin",
  "snapchat",
  "threads",
  "reddit",
  "discord",
] as const;
export const AGE_FILTERS: AgeFilter[] = ["7", "30", "120", "all"];
export const LEAD_SORTS: LeadSort[] = ["best", "newest"];
export const SERVICE_FILTERS: (Service | "all")[] = ["all", ...SERVICES];
export const COUNTRY_FILTERS: CountryFilter[] = ["all", "sa", "eg", "ly", "other", "unknown"];
export const ASSIGNEE_FILTERS: AssigneeFilter[] = ["all", "free", "mine", "others"];
export const DEFAULT_FILTERS: LeadFilters = {
  kind: "request",
  platform: "all",
  view: "todo",
  age: "all",
  sort: "best",
  service: "all",
  country: "all",
  assignee: "all",
  university: "all",
  specialty: "all",
  q: "",
  page: 1,
};

/** The post date, or the day it was found when the platform gives no date. */
export const leadDate = (lead: Pick<Lead, "published_at" | "collected_at">) =>
  lead.published_at ?? lead.collected_at;

/** The text shows a country, and it is not Saudi Arabia. */
export const isAbroad = (lead: Lead) => lead.country !== null && lead.country !== "sa";

export const isUnavailable = (lead: Lead) => lead.availability === "gone" || lead.availability === "private";

/** Someone has written to this student, whatever came next. */
export const stageOf = (lead: Pick<Lead, "status">): Stage | null =>
  STAGES.find((stage) => stage === lead.status) ?? null;

export const kindOf = (lead: Lead): LeadKind =>
  lead.intent === "club" || lead.intent === "mention" ? lead.intent : "request";

const isOfKind = (lead: Lead, kind: LeadKind) => kind === "all" || kindOf(lead) === kind;

const isRejected = (lead: Lead) =>
  isUnavailable(lead) ||
  lead.feedback === "ad" ||
  lead.feedback === "irrelevant" ||
  lead.status === "ignored";

export const IN_VIEW: Record<LeadView, (lead: Lead) => boolean> = {
  todo: (lead) => !isRejected(lead) && lead.feedback === null && !stageOf(lead),
  good: (lead) => !isUnavailable(lead) && lead.feedback === "good" && !stageOf(lead),
  replied: (lead) => stageOf(lead) !== null,
  rejected: isRejected,
  all: () => true,
};

const isWithinDays = (lead: Lead, days: number, now: number) => now - publishedMs(lead) <= days * DAY_MS;

const FRESH_DAYS = 7;
export const isFresh = (lead: Lead, now = Date.now()) => isWithinDays(lead, FRESH_DAYS, now);

const IN_HANDS: Record<AssigneeFilter, (lead: Lead, me: string) => boolean> = {
  all: () => true,
  free: (lead) => lead.assignee === null,
  mine: (lead, me) => lead.assignee === me,
  others: isTakenByOther,
};

const matchesDetails = (lead: Lead, { service, country, university, specialty }: LeadFilters) =>
  (service === "all" || lead.service === service) &&
  (country === "all" || (lead.country ?? "unknown") === country) &&
  (university === "all" || lead.university === university) &&
  (specialty === "all" || lead.specialty === specialty);

const distinct = (values: (string | null)[]) =>
  [...new Set(values.filter((value) => value !== null))].toSorted((a, b) => a.localeCompare(b, "ar"));

export function selectLeads(
  leads: Lead[],
  filters: LeadFilters,
  now = Date.now(),
  me: string = OWNER,
): LeadsPage {
  const words = normalizeArabic(filters.q).split(" ").filter(Boolean);
  const ofKind = leads.filter((lead) => isOfKind(lead, filters.kind));
  const open = ofKind.filter((lead) => !isUnavailable(lead));
  const byDate = ofKind.toSorted((a, b) => publishedMs(b) - publishedMs(a));
  const sorted = filters.sort === "newest" ? byDate : ofKind.toSorted(byPriority(now));
  const onAnyPlatform = sorted.filter((lead) => {
    if (!IN_VIEW[filters.view](lead) || !matchesDetails(lead, filters)) return false;
    if (!IN_HANDS[filters.assignee](lead, me)) return false;
    if (filters.age !== "all" && !isWithinDays(lead, Number(filters.age), now)) return false;
    const haystack = normalizeArabic(`${lead.text} ${lead.note ?? ""}`);
    return words.every((word) => haystack.includes(word));
  });
  const counts: Record<string, number> = {};
  for (const { platform } of onAnyPlatform) counts[platform] = (counts[platform] ?? 0) + 1;
  const matching =
    filters.platform === "all"
      ? onAnyPlatform
      : onAnyPlatform.filter((lead) => lead.platform === filters.platform);
  const page = Math.min(filters.page, Math.max(1, Math.ceil(matching.length / PAGE_SIZE)));
  return {
    items: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total: matching.length,
    page,
    page_size: PAGE_SIZE,
    summary: {
      total: open.length,
      last_week: open.filter((lead) => isFresh(lead, now)).length,
      newest_at: byDate.find((lead) => lead.published_at && !isUnavailable(lead))?.published_at ?? null,
    },
    platform_counts: counts,
    universities: distinct(ofKind.map((lead) => lead.university)),
    specialties: distinct(ofKind.map((lead) => lead.specialty)),
  };
}

/** "all", then every platform the tool searches (even with no results), then any other one in the data. */
export function platformTabs(counts: Record<string, number>, selected: string) {
  const names = new Set<string>([...PLATFORMS, ...Object.keys(counts).toSorted(), selected]);
  names.delete("all");
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return [
    { platform: "all", count: total },
    ...[...names].map((platform) => ({ platform, count: counts[platform] ?? 0 })),
  ];
}

const oneOf = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.find((item) => item === value) ?? fallback;

export function parseFilters(params: URLSearchParams): LeadFilters {
  const page = Number(params.get("page"));
  const platform = params.get("platform") ?? "";
  return {
    kind: oneOf(params.get("kind"), LEAD_KINDS, DEFAULT_FILTERS.kind),
    platform: /^[a-z_]{1,20}$/.test(platform) ? platform : DEFAULT_FILTERS.platform,
    view: oneOf(params.get("view"), LEAD_VIEWS, DEFAULT_FILTERS.view),
    age: oneOf(params.get("age"), AGE_FILTERS, DEFAULT_FILTERS.age),
    sort: oneOf(params.get("sort"), LEAD_SORTS, DEFAULT_FILTERS.sort),
    service: oneOf(params.get("service"), SERVICE_FILTERS, DEFAULT_FILTERS.service),
    country: oneOf(params.get("country"), COUNTRY_FILTERS, DEFAULT_FILTERS.country),
    assignee: oneOf(params.get("assignee"), ASSIGNEE_FILTERS, DEFAULT_FILTERS.assignee),
    university: params.get("university")?.slice(0, 100) || DEFAULT_FILTERS.university,
    specialty: params.get("specialty")?.slice(0, 30) || DEFAULT_FILTERS.specialty,
    q: (params.get("q") ?? "").slice(0, 100),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Only what differs from the defaults, so a plain page keeps a plain address. */
export function filtersToQuery(filters: LeadFilters): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(DEFAULT_FILTERS) as (keyof LeadFilters)[])
    if (filters[key] !== DEFAULT_FILTERS[key]) params.set(key, String(filters[key]));
  return params.toString();
}
