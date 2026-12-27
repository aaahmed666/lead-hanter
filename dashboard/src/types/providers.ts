export const TASK_CODES = ["A", "B", "C", "D", "E", "F"] as const;
export type TaskCode = (typeof TASK_CODES)[number];

/** `asked` waits for a price, `quoted` gave one, `closed` refused, did not answer or does not suit us. */
export const PROVIDER_STATUSES = ["new", "asked", "quoted", "closed"] as const;
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number];

/** What was written to a provider, or what they answered. Contact details are already removed. */
export interface ProviderMessage {
  at: string;
  side: "us" | "them";
  /** Who wrote, on our side. */
  by: string | null;
  text: string;
}

/** Someone who advertises the service. Without a name or a number: those are in their own post. */
export interface Provider {
  id: string;
  platform: string;
  text: string;
  url: string;
  published_at: string | null;
  collected_at: string;
  status: ProviderStatus;
  task: TaskCode | null;
  asked_at: string | null;
  asked_by: string | null;
  reminded_at: string | null;
  /** In riyals. */
  price: number | null;
  days: number | null;
  note: string | null;
  /** The oldest first. */
  messages: ProviderMessage[];
}

/** One thing a person did with a provider. */
export type ProviderAction =
  | { id: string; action: "asked"; task: TaskCode }
  | { id: string; action: "reminded" | "closed" | "reopened" }
  | { id: string; action: "quoted"; price: number; days: number | null; answer?: string };

export interface TaskPrice {
  task: TaskCode;
  quotes: number;
  median: number | null;
  /** Null until there are enough quotes to trust. */
  ours: number | null;
}

export interface PricesPage {
  prices: TaskPrice[];
  /** The next ones to write to today, each with a task. */
  queue: (Provider & { task: TaskCode })[];
  /** How many more may be written to today. */
  left_today: number;
  new_total: number;
  /** No answer since the reminder delay, and not reminded yet. */
  due: Provider[];
  waiting: Provider[];
  quoted: Provider[];
  /** Everyone a person wrote to, the last one first, whatever came of it. */
  asked: Provider[];
}
