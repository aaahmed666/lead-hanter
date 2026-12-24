import { expect, it } from "vitest";
import type { Lead, QueryStats } from "@/types";
import { agentsOf } from "./agents";

const stats = (query: string, run_at?: string) =>
  ({
    query,
    last_run: run_at ? { run_at, status: "ok", found: 1, relevant: 1, ads: 0 } : null,
  }) as QueryStats;

it("gives each platform its phrases, its last search and its requests, in the order of the settings", () => {
  const leads = [
    { platform: "x", intent: "idea" },
    { platform: "x", intent: "mention" },
  ] as Lead[];
  const phrases = [
    stats("site:x.com a", "2026-12-01"),
    stats("site:x.com b", "2026-12-02"),
    stats("site:facebook.com/groups c"),
    stats("(site:t.me) d"),
  ];
  const settings = { x: { every_hours: 1 }, facebook: { every_hours: 6 }, telegram: null };
  expect(agentsOf(settings, phrases, leads)).toEqual([
    { platform: "x", every_hours: 1, phrases: 2, last_run_at: "2026-12-02", saved: 2, requests: 1 },
    { platform: "facebook", every_hours: 6, phrases: 1, last_run_at: null, saved: 0, requests: 0 },
    { platform: "telegram", every_hours: 1, phrases: 1, last_run_at: null, saved: 0, requests: 0 },
  ]);
  expect(agentsOf(undefined, phrases, leads)).toEqual([]);
});
