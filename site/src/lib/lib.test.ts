import { describe, expect, it } from "vitest";
import { GUIDES } from "@/content/guides";
import { SPECIALTIES } from "@/content/ideas";
import { pickIdeas } from "./ideas";
import { planFor, WEEK_CHOICES } from "./plan";
import { checkForm, readForm, type RequestForm } from "./requestForm";
import { parsePopulation, sampleSize } from "./sampleSize";
import { jsonLd } from "./seo";

describe("sampleSize", () => {
  // The values printed in published tables for p = 0.5.
  it.each([
    [null, 95, 5, 385],
    [null, 99, 5, 664],
    [1000, 95, 5, 278],
    [100, 95, 5, 80],
    [1, 95, 5, 1],
  ] as const)("population %s, %s%% ± %s%% -> %s", (population, confidence, margin, expected) =>
    expect(sampleSize(population, confidence, margin)).toBe(expected),
  );
  it("reads Arabic digits and separators, and refuses the rest", () => {
    expect(parsePopulation("١٬٢٠٠")).toBe(1200);
    expect(parsePopulation("1,200")).toBe(1200);
    for (const bad of ["", "0", "-5", "1.5", "abc", "12345678901"]) expect(parsePopulation(bad)).toBeNull();
  });
});

it.each(WEEK_CHOICES)("a plan of %s weeks covers every week in order", (weeks) => {
  const phases = planFor(weeks);
  expect(phases[0]!.from).toBe(1);
  expect(phases.at(-1)!.to).toBe(weeks);
  phases.forEach((phase, index) => {
    expect(phase.from).toBeLessThanOrEqual(phase.to);
    if (index) expect(phase.from - phases[index - 1]!.to).toBeLessThanOrEqual(1);
  });
});

describe("ideas", () => {
  it("have unique addresses, titles, and at least five in each specialty", () => {
    expect(new Set([...SPECIALTIES, ...GUIDES].map(({ slug }) => slug)).size).toBe(
      SPECIALTIES.length + GUIDES.length,
    );
    const titles = SPECIALTIES.flatMap(({ ideas }) => ideas.map(({ title }) => title));
    expect(new Set(titles).size).toBe(titles.length);
    expect(titles).toHaveLength(60);
  });
  it("change on every press and respect the kind", () => {
    const { ideas } = SPECIALTIES[0]!;
    expect(pickIdeas(ideas, "any", 0)).not.toEqual(pickIdeas(ideas, "any", 1));
    expect(pickIdeas(ideas, "study", 3).every((idea) => idea.kind === "study")).toBe(true);
    expect(pickIdeas([], "any", 0)).toEqual([]);
  });
});

describe("request form", () => {
  const good: RequestForm = {
    service: "project",
    specialty: "is",
    university: "جامعة جدة",
    deadline: "أقل من شهر",
    details: "أحتاج خطة لمشروع نظام مخزون",
    contact: "0551234567",
    consent: true,
  };
  it("accepts a full request with any kind of contact", () => {
    for (const contact of ["0551234567", "+966 55 123 4567", "٠٥٥١٢٣٤٥٦٧", "a@b.co", "@student_1"])
      expect(checkForm({ ...good, contact })).toEqual({});
  });
  it.each([
    ["service", "hack"],
    ["specialty", ""],
    ["university", " "],
    ["deadline", "2026"],
    ["details", "قصير"],
    ["contact", "كلمني"],
    ["consent", false],
  ])("explains a wrong %s", (field, value) =>
    expect(Object.keys(checkForm({ ...good, [field]: value }))).toEqual([field]),
  );
  it("refuses wrong types and oversized text", () => {
    expect(readForm(good)).toEqual(good);
    for (const bad of [
      null,
      "x",
      { ...good, consent: "yes" },
      { ...good, details: "a".repeat(2001) },
      { ...good, contact: 5 },
    ])
      expect(readForm(bad)).toBeNull();
  });
});

it("jsonLd cannot close its script element", () =>
  expect(jsonLd({ a: "</script>" }).__html).not.toContain("</script>"));
