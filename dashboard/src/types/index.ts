export const FEEDBACKS = ["good", "ad", "irrelevant"] as const;
export type Feedback = (typeof FEEDBACKS)[number];

/** The steps from first contact to a finished client, in order. */
export const STAGES = ["replied", "interested", "agreed", "done"] as const;
export type Stage = (typeof STAGES)[number];
export const STATUSES = ["new", "reviewed", ...STAGES, "ignored"] as const;
export type LeadStatus = (typeof STATUSES)[number];

export const SERVICES = ["project", "survey", "respondents", "thesis", "idea"] as const;
export type Service = (typeof SERVICES)[number];

export type Intent = "idea" | "data" | "writing" | "general" | "club" | "mention";

/** `other` is a country the text shows but the tool does not name. */
export type Country = "sa" | "eg" | "ly" | "other";

export interface Lead {
  id: string;
  platform: string;
  text: string;
  url: string;
  published_at: string | null;
  collected_at: string;
  score: number;
  intent: Intent;
  status: LeadStatus;
  query: string | null;
  feedback: Feedback | null;
  note: string | null;
  /** Null when the platform offers no way to check. */
  availability: "ok" | "gone" | "private" | null;
  /** Null for clubs and posts that ask for nothing. */
  service: Service | null;
  university: string | null;
  /** A key of `specialties` in config.yaml. */
  specialty: string | null;
  country: Country | null;
  /** When the lead reached its current stage, or was last reminded. */
  stage_at: string | null;
  /** What the student left in the public form, with consent. */
  contact: string | null;
  /** Who answers this student: a member's name, or OWNER. Null until someone takes the request. */
  assignee: string | null;
}

/** `link` lets that person in, and is null while the dashboard is not shared. */
export interface Team {
  members: { name: string; link: string | null }[];
}

/** The person looking at the page. */
export interface Viewer {
  name: string;
  /** At the machine itself, so also allowed to change settings. */
  owner: boolean;
  /** Someone else works on the same leads. */
  team: boolean;
}

export type LeadKind = "request" | "mention" | "club" | "all";
export type LeadView = "todo" | "good" | "replied" | "rejected" | "all";
export type AgeFilter = "7" | "30" | "120" | "all";
export type LeadSort = "best" | "newest";
export type AssigneeFilter = "all" | "free" | "mine" | "others";
export type CountryFilter = "all" | Country | "unknown";

export interface LeadFilters {
  kind: LeadKind;
  /** A platform name, or "all". */
  platform: string;
  view: LeadView;
  age: AgeFilter;
  sort: LeadSort;
  service: Service | "all";
  country: CountryFilter;
  assignee: AssigneeFilter;
  /** A university name, a specialty key, or "all". */
  university: string;
  specialty: string;
  q: string;
  page: number;
}

export interface LeadsPage {
  items: Lead[];
  total: number;
  page: number;
  page_size: number;
  /** Over every open lead of the chosen kind, whatever the other filters. */
  summary: { total: number; last_week: number; newest_at: string | null };
  /** Matches per platform under every filter except the platform itself. */
  platform_counts: Record<string, number>;
  /** The universities and specialties that occur among leads of the chosen kind. */
  universities: string[];
  specialties: string[];
}

export interface TodayPage {
  items: Lead[];
  /** Students who have not answered since the reminder delay. */
  due: number;
}

export interface PipelinePage {
  due: Lead[];
  stages: Record<Stage, Lead[]>;
}

export type ReportPeriod = "7" | "30" | "all";
export interface ReportRow {
  name: string;
  found: number;
  contacted: number;
  interested: number;
  clients: number;
}
export interface Report {
  total: ReportRow;
  platforms: ReportRow[];
  groups: ReportRow[];
  queries: ReportRow[];
  /** What each person took. */
  people: ReportRow[];
}

export interface QuickAdd {
  url: string;
  text: string;
  platform: string;
}
export interface QuickAddResult {
  result: "added" | "exists";
  lead: Lead;
}

export interface Automation {
  auto_search: boolean;
  every_hours: number;
  /** Set in .env. The values never reach the page. */
  telegram_ready: boolean;
  youtube_ready: boolean;
  /** Reads the student groups the user joined on Telegram. */
  telegram_reader: WorkerState;
  /** Takes the presses and notes from the Telegram cards. */
  telegram_bot: WorkerState;
}

export type WorkerState = "running" | "stopped" | "signed_out";

export type TaskKind = "requests" | "replies" | "content" | "review" | "custom";
export interface DailyTask {
  id: string;
  kind: TaskKind;
  title: string;
  steps: string[];
  done_at: string | null;
  done_by: string | null;
}
export interface TaskDay {
  /** yyyy-mm-dd, in Saudi time. */
  date: string;
  /** Set by the last task done. */
  closed_at: string | null;
  tasks: DailyTask[];
}
export interface TaskBoard {
  today: TaskDay;
  /** Newest first. */
  history: TaskDay[];
}

export interface LeadPatch {
  status?: LeadStatus;
  feedback?: Feedback | null;
  note?: string | null;
  /** Take the request, or let it go. */
  claim?: boolean;
}

export const PHRASE_LISTS = [
  "search_queries",
  "keywords",
  "exclude_keywords",
  "coverage_topics",
  "club_keywords",
  "universities",
] as const;
export type PhraseList = (typeof PHRASE_LISTS)[number];

export interface QueryStats {
  query: string;
  /** Null until the tool has tried this phrase. */
  last_run: {
    run_at: string;
    status: "ok" | "blocked" | "failed";
    found: number;
    relevant: number;
    ads: number;
  } | null;
  leads: number;
  good: number;
  rejected: number;
}

export interface Coverage {
  /** Searches needed to visit every university, topic and platform once, and how many are done. */
  total: number;
  done: number;
  per_run: number;
  platforms: string[];
  /** Results found so far for each university already searched. */
  found: Record<string, number>;
}

/** One platform's search, with its own phrases and its own hours. */
export interface SearchAgent {
  platform: string;
  every_hours: number;
  /** How many fixed phrases it has. None for Telegram: its groups are read by the reader. */
  phrases: number;
  last_run_at: string | null;
  saved: number;
  requests: number;
}

export interface SearchConfig extends Record<PhraseList, string[]> {
  /** Changes whenever config.yaml changes; sent back on save so two editors cannot overwrite each other. */
  version: string;
  /** Words that raise the score. Shown and highlighted, edited in config.yaml. */
  signals: string[];
  stats: QueryStats[];
  coverage: Coverage;
  /** In the order they search. */
  agents: SearchAgent[];
}

/** The last search started from the page. */
export interface SearchRun {
  running: boolean;
  started_at: string | null;
  finished_at: string | null;
  /** null until a run ends. */
  ok: boolean | null;
  added: number;
}

export type TelegramStep =
  { step: "token"; token: string } | { step: "start"; code: string } | { step: "test" } | { step: "summary" };
