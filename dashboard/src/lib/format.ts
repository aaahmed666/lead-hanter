import { DAY_MS } from "./constants";

const HOUR_MS = 3_600_000;
const locale = (lang: string) => (lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB");

export const formatNumber = (value: number, lang: string) =>
  new Intl.NumberFormat(locale(lang)).format(value);

/** Shown in Saudi time, the readers' time zone. */
export const formatDate = (iso: string, lang: string) =>
  new Intl.DateTimeFormat(locale(lang), {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Riyadh",
  }).format(new Date(iso));

/** `day` is yyyy-mm-dd, with no time zone of its own. */
export const formatDay = (day: string, lang: string) =>
  new Intl.DateTimeFormat(locale(lang), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));

export const formatAgo = (iso: string, lang: string, now = Date.now()) => {
  const elapsed = Math.max(0, now - Date.parse(iso));
  const format = new Intl.RelativeTimeFormat(locale(lang), { numeric: "auto" });
  return elapsed < DAY_MS
    ? format.format(-Math.floor(elapsed / HOUR_MS), "hour")
    : format.format(-Math.floor(elapsed / DAY_MS), "day");
};
