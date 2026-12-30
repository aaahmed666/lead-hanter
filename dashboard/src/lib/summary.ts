import type { DailyTask, Lead } from "@/types";
import type { PricesPage } from "@/types/providers";
import type { Talks } from "@/types/progress";
import { DAY_MS, SUMMARY_CARDS } from "./constants";
import { kindOf, isAbroad, stageOf } from "./leads";
import { isDue, selectToday } from "./pipeline";

/** From the database: what was done in the last day, and what waits for the owner. */
export interface Activity {
  done: string[];
  needs: string[];
  toStudents: number;
  toProviders: number;
  /** The students we wrote to, with the last thing each one said, if they answered. */
  talks: { status: string; last: string | null }[];
}

interface Day {
  activity: Activity;
  leads: Lead[];
  /** The Telegram conversations, by request. */
  talks?: Talks;
  tasks: DailyTask[];
  prices: PricesPage;
  /** When the last search ended well, or null. */
  searchedAt: string | null;
  /** The Telegram groups the reader joined by itself in the last day. */
  joined: string[];
}

const SNIPPET = 80;
const MAX_LINES = 8;
const short = (text: string) => (text.length > SNIPPET ? `${text.slice(0, SNIPPET)}…` : text);
/** A heading and its lines, or one line that says there is nothing. */
const section = (title: string, lines: string[]) => [
  "",
  title,
  ...(lines.length ? lines.slice(0, MAX_LINES).map((line) => `- ${line}`) : ["- مفيش"]),
  ...(lines.length > MAX_LINES ? [`- و${lines.length - MAX_LINES} كمان في الموقع`] : []),
];

const since = (iso: string | null, now: number) => iso !== null && now - Date.parse(iso) < DAY_MS;

function searchLine(searchedAt: string | null, now: number): string {
  if (!searchedAt) return "البحث: لم يكتمل بحث منذ آخر تشغيل للوحة. افتح صفحة البحث.";
  const hours = Math.floor((now - Date.parse(searchedAt)) / 3_600_000);
  return hours < 1 ? "البحث: شغال، وآخر مرة من أقل من ساعة" : `البحث: آخر مرة اكتمل من ${hours} ساعة`;
}

/** The morning report to the team, in Arabic like their other work texts, and the requests to send with it. */
export function summaryOf(
  { leads, talks, tasks, prices, searchedAt, joined, activity }: Day,
  now = Date.now(),
) {
  const requests = leads.filter((lead) => kindOf(lead) === "request" && !isAbroad(lead));
  const found = requests.filter((lead) => since(lead.collected_at, now)).length;
  const answered = requests.filter((lead) => stageOf(lead) && since(lead.stage_at, now)).length;
  const due = requests.filter((lead) => isDue(lead, now, talks)).length;
  const waiting = selectToday(leads, now).items.slice(0, SUMMARY_CARDS);
  const open = tasks.filter((task) => !task.done_at);
  const asked = [...prices.waiting, ...prices.due];
  const lastSide = (messages: { side: string }[]) => messages.at(-1)?.side;
  const answeredUs = asked.filter((one) => lastSide(one.messages) === "them");
  const silent = asked.length - answeredUs.length;
  const forTeam = activity.talks.filter((talk) => talk.status === "waiting");
  const unanswered = activity.talks.filter((talk) => talk.last === null).length;
  const lines = [
    "☀️ تقرير الصبح",
    ...section("✅ اللي اتعمل آخر 24 ساعة", [
      `طلبات جديدة: ${found}`,
      `طلبة اترد عليهم: ${answered}`,
      `رسايل من تيليجرام: ${activity.toStudents} لطلبة، و${activity.toProviders} سؤال سعر`,
      `جروبات تيليجرام جديدة: ${joined.length ? joined.join("، ") : 0}`,
    ]),
    ...activity.done.slice(-MAX_LINES).map((text) => `- ${short(text)}`),
    ...section("✋ محتاجه منك", [
      ...activity.needs.map(short),
      ...forTeam.map((talk) => `طالب مستني ردك: «${short(talk.last ?? "")}»`),
      ...answeredUs.map((one) => `معلن رد ومفيش سعر لسه: «${short(one.messages.at(-1)?.text ?? "")}»`),
      ...(waiting.length ? [`${waiting.length} طلب مستني رد، وكروتهم تحت`] : []),
    ]),
    ...section("⏳ منتظر ردهم", [
      ...(silent ? [`${silent} معلن اتسألوا عن السعر`] : []),
      ...(unanswered ? [`${unanswered} طالب بعتنالهم`] : []),
    ]),
    ...section("🔁 محتاج متابعة", [
      ...(due ? [`${due} طالب ما ردش من يومين`] : []),
      ...(prices.due.length ? [`${prices.due.length} معلن ما ردش من يومين، ليه تذكير واحد`] : []),
      ...open.map((task) => task.title),
    ]),
    "",
    `💵 أسعار وصلت لحد دلوقتي: ${prices.quoted.length}`,
    searchLine(searchedAt, now),
  ];
  return { text: lines.join("\n"), leads: waiting.map((lead) => lead.id) };
}
