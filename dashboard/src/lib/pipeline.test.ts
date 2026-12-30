import { describe, expect, it } from "vitest";
import { makeLead } from "@/test/fixtures";
import type { AssigneeFilter } from "@/types";
import { DAY_MS } from "./constants";
import { DEFAULT_FILTERS, selectLeads } from "./leads";
import { selectPipeline, selectToday } from "./pipeline";
import { buildReport, groupOf } from "./report";

const NOW = Date.parse("2026-12-23T12:00:00Z");
const ago = (days: number) => new Date(NOW - days * DAY_MS).toISOString();
const ids = (leads: { id: string }[]) => leads.map((lead) => lead.id);

describe("selectToday", () => {
  it("puts a clear request before a newer vague one, and a fresh one before an equal old one", () => {
    const { items } = selectToday(
      [
        makeLead({ id: "vague", score: 3, published_at: ago(0) }),
        makeLead({ id: "clear-old", score: 9, published_at: ago(10) }),
        makeLead({ id: "clear", score: 9, published_at: ago(2) }),
      ],
      NOW,
    );
    expect(ids(items)).toEqual(["clear", "clear-old", "vague"]);
  });
  it("leaves out what is old, foreign, undated, answered, rejected or not a request", () => {
    const { items } = selectToday(
      [
        makeLead({ id: "old", published_at: ago(31) }),
        makeLead({ id: "foreign", country: "other" }),
        makeLead({ id: "undated", published_at: null }),
        makeLead({ id: "answered", status: "replied", stage_at: ago(0) }),
        makeLead({ id: "agreed", status: "agreed", stage_at: ago(0) }),
        makeLead({ id: "rejected", feedback: "ad" }),
        makeLead({ id: "gone", availability: "gone" }),
        makeLead({ id: "club", intent: "club" }),
        makeLead({ id: "by-hand", published_at: null, query: "manual", collected_at: ago(0) }),
      ],
      NOW,
    );
    expect(ids(items)).toEqual(["by-hand"]);
  });
  it("stops at ten", () => {
    const many = Array.from({ length: 14 }, (_, i) => makeLead({ id: String(i) }));
    expect(selectToday(many, NOW).items).toHaveLength(10);
  });
});

it("asks for a reminder two days after a reply, longest wait first", () => {
  const leads = [
    makeLead({ id: "fresh", status: "replied", stage_at: ago(1.9) }),
    makeLead({ id: "due", status: "replied", stage_at: ago(2) }),
    makeLead({ id: "longer", status: "replied", stage_at: ago(6) }),
    makeLead({ id: "interested", status: "interested", stage_at: ago(9) }),
    makeLead({ id: "stopped", status: "ignored" }),
  ];
  const { due, stages } = selectPipeline(leads, NOW);
  expect(ids(due)).toEqual(["longer", "due"]);
  expect(ids(stages.replied)).toEqual(["fresh"]);
  expect(ids(stages.interested)).toEqual(["interested"]);
  expect(selectToday(leads, NOW).due).toBe(2);
});

describe("a student who wrote back on Telegram", () => {
  const lead = makeLead({ id: "a", status: "replied", stage_at: ago(5) });
  const place = (status: string, side: string, days: number, over = {}) => {
    const one = { ...lead, ...over };
    const talks = new Map([["a", { status, side, at: ago(days) }]]);
    const { waiting, due, stages } = selectPipeline([one], NOW, talks);
    expect(selectToday([one], NOW, undefined, talks).due).toBe(due.length);
    if (waiting.length) return "waiting";
    return due.length ? "due" : stages.replied.length ? "replied" : "elsewhere";
  };
  it.each([
    ["asked and nobody answered", "waiting", "them", 3, "waiting"],
    ["got our automatic answer, and needs the team", "waiting", "us", 3, "waiting"],
    ["wrote after a teammate took over", "manual", "them", 3, "waiting"],
    ["was answered yesterday", "manual", "us", 1, "replied"],
    ["was answered, then went silent", "open", "us", 3, "due"],
    ["asked us to stop", "stopped", "them", 3, "replied"],
  ])("%s", (_, status, side, days, expected) => expect(place(status, side, days)).toBe(expected));
  it("leaves the list when the team records its answer, and the student is refused or done", () => {
    expect(place("waiting", "them", 3, { stage_at: ago(1) })).toBe("replied");
    expect(place("waiting", "them", 3, { status: "ignored" })).toBe("elsewhere");
    expect(place("waiting", "them", 3, { status: "done" })).toBe("elsewhere");
  });
});

describe("report", () => {
  const telegram = { platform: "telegram", url: "https://t.me/KSUStudents/5", query: "q1" };
  const leads = [
    makeLead({ id: "1", ...telegram, collected_at: ago(40), status: "agreed", stage_at: ago(1) }),
    makeLead({ id: "2", ...telegram, collected_at: ago(1), status: "replied", stage_at: ago(1) }),
    makeLead({ id: "3", collected_at: ago(1) }),
    makeLead({ id: "4", collected_at: ago(1), intent: "mention" }),
  ];
  it("counts what happened inside the period, sources with clients first", () => {
    const week = buildReport(leads, "7", NOW);
    expect(week.total).toEqual({ name: "total", found: 2, contacted: 2, interested: 1, clients: 1 });
    expect(week.platforms.map((row) => [row.name, row.found, row.clients])).toEqual([
      ["telegram", 1, 1],
      ["x", 1, 0],
    ]);
    expect(week.groups).toHaveLength(1);
    expect(week.queries).toEqual([{ name: "q1", found: 1, contacted: 2, interested: 1, clients: 1 }]);
    expect(buildReport(leads, "all", NOW).total.found).toBe(3);
    expect(buildReport([], "7", NOW)).toMatchObject({ total: { found: 0 }, platforms: [] });
  });
  it("still counts a student who refused after we wrote to them, on the days it happened", () => {
    const refused = [makeLead({ id: "r", collected_at: ago(20), status: "ignored" })];
    const history = new Map([["r", { replied: ago(20), interested: ago(3) }]]);
    expect(buildReport(refused, "7", NOW).total).toMatchObject({ contacted: 0 });
    expect(buildReport(refused, "7", NOW, history).total).toMatchObject({
      found: 0,
      contacted: 1,
      interested: 1,
      clients: 0,
    });
    expect(buildReport(refused, "30", NOW, history).total).toMatchObject({ found: 1, contacted: 1 });
  });
  it.each([
    ["telegram", "https://t.me/s/uqu_1/7", "uqu_1"],
    ["facebook", "https://www.facebook.com/groups/123/posts/4", "123"],
    ["facebook", "https://www.facebook.com/page/posts/4", null],
    ["reddit", "https://www.reddit.com/r/saudiarabia/comments/1", "r/saudiarabia"],
    ["x", "https://x.com/a/status/1", null],
    ["whatsapp", "", null],
  ])("group of %s %s", (platform, url, group) => expect(groupOf({ platform, url })).toBe(group));
});

describe("who answers", () => {
  const leads = [null, "owner", "سارة"].map((assignee, i) => makeLead({ id: `a${i}`, assignee }));
  const shown = (assignee: AssigneeFilter, me: string) =>
    selectLeads(leads, { ...DEFAULT_FILTERS, assignee }, NOW, me).items.map((lead) => lead.id);

  it("filters by the person looking", () => {
    expect(shown("free", "سارة")).toEqual(["a0"]);
    expect(shown("mine", "سارة")).toEqual(["a2"]);
    expect(shown("others", "سارة")).toEqual(["a1"]);
    expect(shown("mine", "owner")).toEqual(["a1"]);
  });
  it("counts what each person took", () => {
    expect(buildReport(leads, "all", NOW).people.map((row) => [row.name, row.found])).toEqual([
      ["owner", 1],
      ["سارة", 1],
    ]);
  });
});

it("keeps a student from another country out of today, whichever country it is", () => {
  const leads = (["sa", "eg", "ly", "other", null] as const).map((country) =>
    makeLead({ id: country ?? "unknown", country, published_at: ago(1) }),
  );
  expect(ids(selectToday(leads, NOW).items).toSorted()).toEqual(["sa", "unknown"]);
});
