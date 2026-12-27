import type { PricesPage, Provider, TaskCode, TaskPrice } from "@/types/providers";
import { TASK_CODES } from "@/types/providers";
import { normalizeArabic } from "./arabic";
import { ASKS_PER_DAY, COMPANY_SHARE, DAY_MS, MIN_QUOTES, REMIND_AFTER_DAYS } from "./constants";
import { dayOf } from "./saudiTime";

/** One fixed description per task, so every price answers the same question. In Arabic: providers read it. */
export const TASK_TEXTS: Record<TaskCode, string> = {
  A: "تحليل استبيان على SPSS: 100 رد، 20 سؤال، 3 فرضيات، مع الجداول وتفسير مكتوب للنتائج.",
  B: "تصميم عرض بوربوينت من 15 شريحة، والمحتوى جاهز.",
  C: "تنسيق رسالة من 80 صفحة: عناوين وفهرس تلقائي ومراجع APA.",
  D: "تدقيق لغوي لنص عربي من 10,000 كلمة.",
  E: "جلسة شرح SPSS أونلاين لمدة ساعة.",
  F: "جلسة أونلاين لمدة ساعة لشرح ومراجعة كود كتبه الطالب.",
};

export const askMessage = (
  task: TaskCode,
) => `السلام عليكم، معكم فريق «آخر نسخة للخدمات الطلابية». شفنا إعلانكم وندوّر على متعاونين نحوّل لهم شغل من طلابنا.
عندنا مهمة نبي نعرف سعرها عندكم: ${TASK_TEXTS[task]}
كم السعر بالريال؟ وكم مدة التسليم؟ وهل التعديلات داخلة في السعر؟
وإذا ما يناسبكم التعاون، ولا يهمكم، وما راح نراسلكم مرة ثانية.`;

export const REMINDER =
  "السلام عليكم، نذكّركم برسالتنا عن سعر المهمة. إذا مهتمين بالتعاون يسعدنا ردكم، وإذا لا فشكرًا لوقتكم.";

const TASK_WORDS: [TaskCode, string[]][] = [
  ["A", ["spss", "احصائي", "استبيان"]],
  ["B", ["بوربوينت", "عروض", "عرض تقديمي"]],
  ["D", ["تدقيق", "مدقق"]],
  ["C", ["تنسيق"]],
  ["F", ["برمج", "كود"]],
];

/** The task their ad speaks about, or the one with the fewest prices so far. */
export function taskFor(text: string, prices: TaskPrice[]): TaskCode {
  const ad = normalizeArabic(text);
  const named = TASK_WORDS.find(([, words]) => words.some((word) => ad.includes(normalizeArabic(word))));
  return named?.[0] ?? prices.toSorted((a, b) => a.quotes - b.quotes)[0]?.task ?? "A";
}

/** The middle price, so one strange answer does not move it. */
export function median(values: number[]): number | null {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length / 2;
  const [low, high] = [sorted[Math.ceil(middle) - 1], sorted[Math.floor(middle)]];
  return low === undefined || high === undefined ? null : (low + high) / 2;
}

/** Our price keeps the company's share, rounded to ten riyals. */
export const ourPrice = (cost: number) => Math.round(cost / (1 - COMPANY_SHARE) / 10) * 10;

export const pricesOf = (providers: Provider[]): TaskPrice[] =>
  TASK_CODES.map((task) => {
    const quotes = providers.flatMap((one) => (one.task === task && one.price !== null ? [one.price] : []));
    const middle = median(quotes);
    return {
      task,
      quotes: quotes.length,
      median: middle,
      ours: middle !== null && quotes.length >= MIN_QUOTES ? ourPrice(middle) : null,
    };
  });

const time = (iso: string | null) => (iso ? Date.parse(iso) : 0);
const newestFirst = (a: Provider, b: Provider) =>
  time(b.published_at ?? b.collected_at) - time(a.published_at ?? a.collected_at);

export function selectPrices(all: Provider[], now = Date.now()): PricesPage {
  const prices = pricesOf(all);
  const inStatus = (status: Provider["status"]) => all.filter((one) => one.status === status);
  const askedToday = all.filter(
    (one) => one.asked_at && dayOf(Date.parse(one.asked_at)) === dayOf(now),
  ).length;
  const left_today = Math.max(0, ASKS_PER_DAY - askedToday);
  const fresh = inStatus("new").toSorted(newestFirst);
  const asked = inStatus("asked").toSorted((a, b) => time(a.asked_at) - time(b.asked_at));
  const isDue = (one: Provider) =>
    one.reminded_at === null && now - time(one.asked_at) >= REMIND_AFTER_DAYS * DAY_MS;
  return {
    prices,
    queue: fresh.slice(0, left_today).map((one) => ({ ...one, task: taskFor(one.text, prices) })),
    left_today,
    new_total: fresh.length,
    due: asked.filter(isDue),
    waiting: asked.filter((one) => !isDue(one)),
    asked: all.filter((one) => one.asked_at !== null).toSorted((a, b) => time(b.asked_at) - time(a.asked_at)),
    quoted: inStatus("quoted").toSorted((a, b) => (a.price ?? 0) - (b.price ?? 0)),
  };
}

const latinDigits = (text: string) =>
  text.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/(\d)[,٬](?=\d{3})/g, "$1");
const NUMBER = "(\\d+(?:\\.\\d+)?)";
const CURRENCY = "(?:ريال|ر\\.?\\s?س|sar|sr)";
const PRICE_PATTERNS = [
  `${NUMBER}\\s*${CURRENCY}`,
  `${CURRENCY}\\s*${NUMBER}`,
  `(?:السعر|سعرها|بسعر|التكلفة)\\D{0,12}${NUMBER}`,
];
const HOURS = /(\d+(?:\.\d+)?)\s*(?:ساعة|ساعه|ساعات)/;
const DAYS = /(\d+(?:\.\d+)?)\s*(?:يوم|ايام|أيام)/;

/** The price and the days in a pasted answer. A person checks them before they are saved. */
export function readAnswer(answer: string): { price: number | null; days: number | null } {
  const text = latinDigits(answer.toLowerCase());
  const price = PRICE_PATTERNS.map((pattern) => new RegExp(pattern).exec(text)?.[1]).find(Boolean);
  const days = DAYS.exec(text)?.[1];
  const hours = HOURS.exec(text)?.[1];
  const words = /يومين/.test(text)
    ? 2
    : /اسبوعين|أسبوعين/.test(text)
      ? 14
      : /اسبوع|أسبوع/.test(text)
        ? 7
        : null;
  return {
    price: price ? Number(price) : null,
    days: days ? Number(days) : (words ?? (hours ? Math.ceil(Number(hours) / 24) : null)),
  };
}
