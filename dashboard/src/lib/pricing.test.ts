import { describe, expect, it } from "vitest";
import type { Provider } from "@/types/providers";
import { ASKS_PER_DAY, DAY_MS } from "./constants";
import { askMessage, median, ourPrice, pricesOf, readAnswer, selectPrices, taskFor } from "./pricing";

const NOW = Date.parse("2026-12-27T12:00:00Z");
const ago = (days: number) => new Date(NOW - days * DAY_MS).toISOString();
const provider = (id: string, values: Partial<Provider> = {}): Provider => ({
  id,
  platform: "x",
  text: "تحليل احصائي",
  url: "https://x.com/a/status/1",
  published_at: null,
  collected_at: ago(1),
  status: "new",
  task: null,
  asked_at: null,
  asked_by: null,
  reminded_at: null,
  price: null,
  days: null,
  note: null,
  messages: [],
  ...values,
});
const quote = (id: string, price: number) => provider(id, { status: "quoted", task: "B", price });

it("takes the middle price, so one strange answer does not move it", () => {
  expect(median([300, 60, 100, 80, 120])).toBe(100);
  expect(median([100, 200])).toBe(150);
  expect(median([])).toBeNull();
  expect(ourPrice(100)).toBe(150);
});

it("shows our price only after five answers", () => {
  const four = [60, 80, 100, 120].map((price, i) => quote(String(i), price));
  expect(pricesOf(four)[1]).toEqual({ task: "B", quotes: 4, median: 90, ours: null });
  expect(pricesOf([...four, quote("e", 300)])[1]).toMatchObject({ quotes: 5, median: 100, ours: 150 });
});

it("asks about what the ad offers, or what has the fewest prices", () => {
  const prices = pricesOf([]);
  expect(taskFor("تصميم عروض بوربوينت احترافية", prices)).toBe("B");
  expect(taskFor("مدقق لغوي", prices)).toBe("D");
  expect(taskFor("خدمات طلابية", [{ task: "A", quotes: 3, median: 1, ours: null }, ...prices.slice(4)])).toBe(
    "E",
  );
  expect(askMessage("D")).toContain("10,000 كلمة");
  expect(askMessage("D")).not.toMatch(/نسخة|فريق|\{/);
});

describe("the day's list", () => {
  it("stops at the daily limit, and gives the newest ads first", () => {
    const fresh = Array.from({ length: 20 }, (_, i) => provider(`n${i}`, { published_at: ago(i + 1) }));
    const asked = [0, 1, 2].map((i) => provider(`a${i}`, { status: "asked", asked_at: ago(0) }));
    const page = selectPrices(
      [...fresh, ...asked, provider("old", { status: "asked", asked_at: ago(1) })],
      NOW,
    );
    expect([page.left_today, page.new_total, page.queue.length]).toEqual([
      ASKS_PER_DAY - 3,
      20,
      ASKS_PER_DAY - 3,
    ]);
    expect(page.queue[0]).toMatchObject({ id: "n0", task: "A" });
  });
  it("reminds once, after two days", () => {
    const page = selectPrices(
      [
        provider("due", { status: "asked", asked_at: ago(2) }),
        provider("early", { status: "asked", asked_at: ago(1.9) }),
        provider("reminded", { status: "asked", asked_at: ago(9), reminded_at: ago(5) }),
        provider("closed", { status: "closed", asked_at: ago(9) }),
      ],
      NOW,
    );
    expect(page.due.map((one) => one.id)).toEqual(["due"]);
    expect(page.waiting.map((one) => one.id)).toEqual(["reminded", "early"]);
  });
});

it.each([
  ["السعر 450 ريال والتسليم خلال 3 ايام", 450, 3],
  ["بـ ١٬٢٠٠ ريال، أسبوع", 1200, 7],
  ["200 SAR خلال يومين", 200, 2],
  ["التكلفة تكون 90، خلال 48 ساعة", 90, 2],
  ["1,500 ر.س لمدة 10 أيام", 1500, 10],
  ["كلمني خاص 100 رد", null, null],
])("reads %s", (answer, price, days) => {
  expect(readAnswer(answer)).toEqual({ price, days });
});
