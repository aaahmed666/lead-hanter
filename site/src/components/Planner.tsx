"use client";

import { useState } from "react";
import { planFor, WEEK_CHOICES, type Weeks } from "@/lib/plan";
import { Choices } from "./ui";

const OPTIONS = WEEK_CHOICES.map((weeks) => ({
  value: String(weeks) as `${Weeks}`,
  label: weeks > 10 ? `${weeks} أسبوعًا` : `${weeks} أسابيع`,
}));
const weekLabel = (from: number, to: number) =>
  from === to ? `الأسبوع ${from}` : `الأسابيع ${from} إلى ${to}`;

/** One per phase, darker as the committee gets closer; the last is the highlighter. */
const PHASE_COLOURS = ["bg-petrol/30", "bg-petrol/50", "bg-petrol/75", "bg-petrol-deep", "bg-marker"];

/** The weeks left before the committee, drawn to scale. Each week has the colour of the phase it ends in. */
export function Planner() {
  const [weeks, setWeeks] = useState<Weeks>(12);
  const phases = planFor(weeks);
  return (
    <div className="flex flex-col gap-6">
      <Choices
        name="weeks"
        label="كم بقي على المناقشة؟"
        value={`${weeks}`}
        options={OPTIONS}
        onChange={(value) => setWeeks(Number(value) as Weeks)}
      />
      <div aria-hidden className="grid h-10 gap-1" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }}>
        {Array.from({ length: weeks }, (_, index) => (
          <span
            key={index}
            className={`rounded-xs ${PHASE_COLOURS[phases.findLastIndex(({ from }) => from <= index + 1)]}`}
          />
        ))}
      </div>
      <ol aria-live="polite" className="flex flex-col">
        {phases.map((phase, index) => (
          <li
            key={phase.name}
            className="grid gap-x-6 border-t border-line py-3 last:border-b sm:grid-cols-[10rem_14rem_1fr]"
          >
            <span className="flex items-center gap-3 text-soft tabular-nums">
              <span aria-hidden className={`size-3.5 shrink-0 rounded-xs ${PHASE_COLOURS[index]}`} />
              <span>{weekLabel(phase.from, phase.to)}</span>
            </span>
            <strong className="font-semibold">{phase.name}</strong>
            <span>{phase.task}</span>
          </li>
        ))}
      </ol>
      {weeks === 4 && (
        <p className="max-w-prose">
          أربعة أسابيع تكفي لنسخة صغيرة محكمة. الأفضل حذف المزايا الإضافية من الآن، والاتفاق مع المشرف على ذلك
          كتابة.
        </p>
      )}
    </div>
  );
}
