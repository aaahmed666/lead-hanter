import { expect, it } from "vitest";
import type { DailyTask } from "@/types";
import { makeLead } from "@/test/fixtures";
import { DAY_MS } from "./constants";
import { selectPrices } from "./pricing";
import { summaryOf } from "./summary";

const NOW = Date.parse("2026-12-27T18:00:00Z");
const ago = (days: number) => new Date(NOW - days * DAY_MS).toISOString();

it("counts the day, and sends the clear requests nobody answered", () => {
  const request = { intent: "general", country: "sa", feedback: null, availability: null } as const;
  const leads = [
    makeLead({ ...request, id: "new", status: "new", published_at: ago(1), collected_at: ago(0.5) }),
    makeLead({ ...request, id: "answered", status: "replied", collected_at: ago(3), stage_at: ago(0.1) }),
    makeLead({ ...request, id: "due", status: "replied", collected_at: ago(9), stage_at: ago(3) }),
    makeLead({
      ...request,
      id: "abroad",
      country: "eg",
      status: "new",
      published_at: ago(1),
      collected_at: ago(0.5),
    }),
  ];
  const task = { id: "a", kind: "custom" as const, steps: [], done_by: null };
  const tasks: DailyTask[] = [
    { ...task, title: "خلصت", done_at: ago(0) },
    { ...task, id: "b", title: "انشر ريل", done_at: null },
  ];
  const day = {
    leads,
    tasks,
    prices: selectPrices([], NOW),
    searchedAt: ago(0.25),
    joined: ["طلاب جامعة تبوك"],
  };
  const { text, leads: waiting } = summaryOf(day, NOW);
  expect(waiting).toEqual(["new"]);
  for (const line of [
    "طلبات جديدة: 1",
    "رديتم على: 1",
    "من يومين): 1",
    "من 6 ساعة",
    "اشتركنا فيها: 1",
    "- طلاب جامعة تبوك",
    "المهام: 1 من 2",
    "- انشر ريل",
  ])
    expect(text).toContain(line);
  expect(text).not.toContain("- خلصت");
  expect(summaryOf({ ...day, searchedAt: null }, NOW).text).toContain("لم يكتمل بحث");
});
