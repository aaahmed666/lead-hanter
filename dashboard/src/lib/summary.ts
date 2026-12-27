import type { DailyTask, Lead } from "@/types";
import type { PricesPage } from "@/types/providers";
import { DAY_MS, SUMMARY_CARDS } from "./constants";
import { kindOf, isAbroad, stageOf } from "./leads";
import { isDue, selectToday } from "./pipeline";

interface Day {
  leads: Lead[];
  tasks: DailyTask[];
  prices: PricesPage;
  /** When the last search ended well, or null. */
  searchedAt: string | null;
  /** The Telegram groups the reader joined by itself in the last day. */
  joined: string[];
}

const since = (iso: string | null, now: number) => iso !== null && now - Date.parse(iso) < DAY_MS;

function searchLine(searchedAt: string | null, now: number): string {
  if (!searchedAt) return "البحث: لم يكتمل بحث منذ آخر تشغيل للوحة. افتح صفحة البحث.";
  const hours = Math.floor((now - Date.parse(searchedAt)) / 3_600_000);
  return hours < 1 ? "البحث: شغال، وآخر مرة من أقل من ساعة" : `البحث: آخر مرة اكتمل من ${hours} ساعة`;
}

/** The evening message to the team, in Arabic like their other work texts, and the requests to send with it. */
export function summaryOf({ leads, tasks, prices, searchedAt, joined }: Day, now = Date.now()) {
  const requests = leads.filter((lead) => kindOf(lead) === "request" && !isAbroad(lead));
  const found = requests.filter((lead) => since(lead.collected_at, now)).length;
  const answered = requests.filter((lead) => stageOf(lead) && since(lead.stage_at, now)).length;
  const due = requests.filter((lead) => isDue(lead, now)).length;
  const waiting = selectToday(leads, now).items.slice(0, SUMMARY_CARDS);
  const open = tasks.filter((task) => !task.done_at);
  const lines = [
    "ملخص اليوم",
    "",
    `طلبات جديدة: ${found}`,
    `رديتم على: ${answered}`,
    `أهم طلبات لسه مستنية رد: ${waiting.length}`,
    `محتاج متابعة (بعتنا ومردش من يومين): ${due}`,
    "",
    `أسعار مقدمي الخدمة: ${prices.quoted.length} سعر وصل، ${prices.waiting.length + prices.due.length} مستني رد`,
    `للسؤال: ${prices.new_total} معلن جديد، وباقي ${prices.left_today} رسايل النهارده`,
    "",
    searchLine(searchedAt, now),
    `جروبات تيليجرام جديدة اشتركنا فيها: ${joined.length}`,
    ...joined.map((title) => `- ${title}`),
    `المهام: ${tasks.length - open.length} من ${tasks.length}`,
    ...open.map((task) => `- ${task.title}`),
  ];
  return { text: lines.join("\n"), leads: waiting.map((lead) => lead.id) };
}
