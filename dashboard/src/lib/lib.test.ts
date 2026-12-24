import { describe, expect, it } from "vitest";
import { makeLead } from "@/test/fixtures";
import type { QueryStats } from "@/types";
import { adviseQuery } from "./advice";
import { buildMatcher, highlightParts } from "./arabic";
import { coverageOf } from "./coverage";
import { formatAgo, formatDate, formatNumber } from "./format";
import { DEFAULT_FILTERS, filtersToQuery, parseFilters, platformTabs, selectLeads } from "./leads";
import { checkPhrase } from "./phrases";
import { httpsUrl } from "./url";

const NOW = Date.parse("2026-12-22T12:00:00Z");

describe("highlightParts", () => {
  const marked = (text: string, phrases: string[]) =>
    highlightParts(text, buildMatcher(phrases))
      .filter((p) => p.match)
      .map((p) => p.text);

  it("matches the way the Python scorer does", () => {
    expect(marked("ابغى مشروع التخرج حقي", ["مشروع تخرج"])).toEqual(["مشروع التخرج"]);
    expect(marked("ساعدوني في فكرتي", ["فكرة"])).toEqual(["فكرتي"]);
    expect(marked("مراجعة قبل الاختبار", ["مراجع"])).toEqual([]);
    expect(marked("ما اعرف احلل spss", ["SPSS"])).toEqual(["spss"]);
  });
  it("keeps the original spelling, diacritics and emoji", () => {
    const text = "🎓 أفكارُ مشـروع تخرُّج 😭";
    const parts = highlightParts(text, buildMatcher(["افكار مشروع تخرج"]));
    expect(parts.map((p) => p.text).join("")).toBe(text);
    expect(parts.find((p) => p.match)?.text).toContain("مشـروع");
  });
  it("returns plain text without phrases, and treats regex characters as text", () => {
    expect(highlightParts("نص", buildMatcher([]))).toEqual([{ text: "نص", match: false }]);
    expect(marked("c++ (project) project", ["(project)", "c++"])).toEqual(["c++", "(project)"]);
  });
});

describe("selectLeads", () => {
  const leads = [
    makeLead({ id: "old", published_at: "2026-10-01T00:00:00Z" }),
    makeLead({ id: "new" }),
    makeLead({ id: "ad", feedback: "ad" }),
    makeLead({ id: "good", feedback: "good" }),
    makeLead({ id: "replied", feedback: "good", status: "replied" }),
    makeLead({ id: "undated", published_at: null, text: "أحتاج تحليل" }),
  ];
  const ids = (over: object) =>
    selectLeads(leads, { ...DEFAULT_FILTERS, ...over }, NOW).items.map((l) => l.id);

  it("splits leads into views, best first", () => {
    expect(ids({})).toEqual(["new", "undated", "old"]);
    expect(ids({ sort: "newest" })).toEqual(["new", "old", "undated"]);
    expect(ids({ view: "good" })).toEqual(["good"]);
    expect(ids({ view: "replied" })).toEqual(["replied"]);
    expect(ids({ view: "rejected" })).toEqual(["ad"]);
    expect(ids({ view: "all" })).toHaveLength(6);
  });
  it("filters by age and by text, whatever the hamza", () => {
    expect(ids({ age: "30" })).toEqual(["new"]);
    expect(ids({ q: "احتاج تحليل" })).toEqual(["undated"]);
  });
  it("filters by service, country, university and specialty, and lists what occurs", () => {
    const mixed = [
      makeLead({ id: "a", service: "thesis", country: "sa", university: "جامعة جدة", specialty: "is" }),
      makeLead({ id: "b", service: "survey", country: "other" }),
      makeLead({ id: "c", service: "project" }),
    ];
    const pick = (over: object) => selectLeads(mixed, { ...DEFAULT_FILTERS, ...over }, NOW);
    for (const over of [
      { service: "thesis" },
      { country: "sa" },
      { university: "جامعة جدة" },
      { specialty: "is" },
    ])
      expect(pick(over).items.map((l) => l.id)).toEqual(["a"]);
    expect(pick({ country: "unknown" }).items.map((l) => l.id)).toEqual(["c"]);
    expect(pick({ service: "survey" })).toMatchObject({ universities: ["جامعة جدة"], specialties: ["is"] });
  });
  it("keeps clubs apart from requests, and sets deleted posts aside", () => {
    const mixed = [
      makeLead({ id: "request" }),
      makeLead({ id: "club", intent: "club", platform: "instagram" }),
      makeLead({ id: "mention", intent: "mention" }),
      makeLead({ id: "gone", availability: "gone", platform: "tiktok" }),
      makeLead({ id: "private", availability: "private", feedback: "good" }),
    ];
    const pick = (over: object) => selectLeads(mixed, { ...DEFAULT_FILTERS, ...over }, NOW);
    expect(pick({}).items.map((l) => l.id)).toEqual(["request"]);
    expect(pick({ kind: "club" }).items.map((l) => l.id)).toEqual(["club"]);
    expect(pick({ view: "good" }).items).toEqual([]);
    expect(pick({ view: "rejected" }).items.map((l) => l.id)).toEqual(["gone", "private"]);
    expect(pick({ kind: "all", platform: "instagram" }).items.map((l) => l.id)).toEqual(["club"]);
    expect(pick({ kind: "mention" }).items.map((l) => l.id)).toEqual(["mention"]);
    expect(pick({ kind: "all" }).summary.total).toBe(3);
    const onX = pick({ kind: "all", platform: "x" });
    expect([onX.total, onX.platform_counts]).toEqual([2, { x: 2, instagram: 1 }]);
    const tabs = platformTabs(onX.platform_counts, "x");
    expect(tabs[0]).toEqual({ platform: "all", count: 3 });
    expect(tabs.find((tab) => tab.platform === "youtube")?.count).toBe(0);
    expect(platformTabs({ mastodon: 1 }, "all").at(-1)).toEqual({ platform: "mastodon", count: 1 });
  });
  it("clamps a page past the end and summarises every lead", () => {
    const many = Array.from({ length: 21 }, (_, i) => makeLead({ id: String(i) }));
    const page = selectLeads(many, { ...DEFAULT_FILTERS, page: 9 }, NOW);
    expect([page.page, page.items.length, page.total]).toEqual([3, 1, 21]);
    expect(selectLeads(leads, { ...DEFAULT_FILTERS, view: "rejected" }, NOW).summary).toMatchObject({
      total: 6,
      last_week: 4,
    });
    expect(selectLeads([], DEFAULT_FILTERS, NOW).summary.newest_at).toBeNull();
  });
});

describe("filters in the address", () => {
  it("round-trips and drops bad values", () => {
    const filters = {
      kind: "club",
      platform: "x",
      view: "good",
      age: "30",
      sort: "newest",
      service: "thesis",
      country: "unknown",
      assignee: "mine",
      university: "جامعة جدة",
      specialty: "is",
      q: "تحليل",
      page: 2,
    } as const;
    expect(parseFilters(new URLSearchParams(filtersToQuery(filters)))).toEqual(filters);
    expect(
      parseFilters(
        new URLSearchParams(
          "view=zzz&age=1&page=-3&kind=a&platform=A!&sort=z&service=z&country=z&university=",
        ),
      ),
    ).toEqual(DEFAULT_FILTERS);
    expect(filtersToQuery(DEFAULT_FILTERS)).toBe("");
  });
});

describe("adviseQuery", () => {
  const run = (over = {}) => ({ run_at: "", status: "ok" as const, found: 5, relevant: 4, ads: 1, ...over });
  const stats = (over: Partial<QueryStats>): QueryStats => ({
    query: "q",
    last_run: null,
    leads: 0,
    good: 0,
    rejected: 0,
    ...over,
  });
  it.each([
    [stats({}), "untested"],
    [stats({ leads: 2 }), "review"],
    [stats({ last_run: run() }), "review"],
    [stats({ last_run: run({ status: "blocked" }) }), "blocked"],
    [stats({ last_run: run({ status: "failed" }) }), "failed"],
    [stats({ last_run: run({ found: 0, relevant: 0, ads: 0 }) }), "no_results"],
    [stats({ last_run: run({ relevant: 0, ads: 0 }) }), "off_topic"],
    [stats({ last_run: run({ relevant: 1, ads: 4 }) }), "mostly_ads"],
    [stats({ last_run: run({ status: "blocked" }), leads: 2, good: 1 }), "good"],
    [stats({ last_run: run(), leads: 2, rejected: 2 }), "rejected"],
  ])("case %#", (input, expected) => expect(adviseQuery(input)).toBe(expected));
});

describe("format", () => {
  it("shows Saudi time and Latin digits", () => {
    expect(formatDate("2026-11-24T21:37:00Z", "en")).toContain("25 November 2026");
    expect(formatDate("2026-11-24T21:37:00Z", "ar")).toMatch(/25.*2026/);
    expect(formatNumber(6000, "ar")).toBe("6,000");
  });
  it("uses hours under a day and days after", () => {
    expect(formatAgo("2026-12-22T09:00:00Z", "en", NOW)).toBe("3 hours ago");
    expect(formatAgo("2026-11-25T09:00:00Z", "en", NOW)).toBe("27 days ago");
    expect(formatAgo("2026-12-20T09:00:00Z", "en", NOW)).toBe("2 days ago");
  });
});

it("coverageOf counts answered searches per university", () => {
  const lists = {
    groups: [["x.com", "t.me"], ["reddit.com"]],
    topics: ["نادي"],
    universities: ["جامعة أ", "جامعة ب"],
    perRun: 2,
  };
  const answered = [
    { query: "(site:x.com OR site:t.me) نادي جامعة أ", relevant: 3 },
    { query: "(site:reddit.com) نادي جامعة أ", relevant: 1 },
    { query: "something else", relevant: 9 },
  ];
  expect(coverageOf(lists, answered)).toEqual({
    total: 4,
    done: 2,
    per_run: 2,
    platforms: ["x.com", "t.me", "reddit.com"],
    found: { "جامعة أ": 4 },
  });
});

it("checkPhrase explains what is wrong", () => {
  expect(checkPhrase("  ", [])).toBe("required");
  expect(checkPhrase("a".repeat(201), [])).toBe("too_long");
  expect(checkPhrase("افكار", ["أفكار"])).toBe("duplicate");
  expect(checkPhrase("جديد", ["أفكار"])).toBeNull();
});

it("httpsUrl refuses anything but https", () => {
  expect(httpsUrl("https://x.com/a")).toBe("https://x.com/a");
  for (const bad of ["javascript:alert(1)", "http://x.com", "nope"]) expect(httpsUrl(bad)).toBeNull();
});
