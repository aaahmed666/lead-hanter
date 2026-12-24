export const WEEK_CHOICES = [16, 12, 8, 4] as const;
export type Weeks = (typeof WEEK_CHOICES)[number];

export interface Phase {
  name: string;
  task: string;
  from: number;
  to: number;
}

/** End of each phase as a share of the time left. */
const PHASES = [
  { name: "الفكرة والمقترح", task: "سؤال واحد واضح وموافقة المشرف", until: 0.2 },
  { name: "المراجع والمتطلبات", task: "ما يحتاجه التنفيذ، وفصل الدراسات السابقة", until: 0.4 },
  { name: "التنفيذ أو جمع البيانات", task: "أصغر نسخة تعمل، ثم الإضافات", until: 0.75 },
  { name: "الكتابة والمراجعة", task: "النتائج والخلاصة وملاحظات المشرف", until: 0.9 },
  { name: "التدريب على العرض", task: "عرض تجريبي وأسئلة اللجنة", until: 1 },
] as const;

/** Whole weeks, one at least for each phase that fits. In a short plan the first or last phases share a week. */
export function planFor(weeks: Weeks): Phase[] {
  let previous = 0;
  return PHASES.map(({ name, task, until }) => {
    const to = Math.max(1, Math.round(until * weeks));
    const from = Math.min(previous + 1, to);
    previous = to;
    return { name, task, from, to };
  });
}
