"use client";

import { Check, Minus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cardClass } from "@/components/ui/Card";
import { formatDay, formatNumber } from "@/lib/format";
import { usePersonName, useViewer } from "@/providers/ViewerProvider";
import type { TaskDay } from "@/types";

function HistoryDay({ day }: { day: TaskDay }) {
  const { t, i18n } = useTranslation();
  const { team } = useViewer();
  const personName = usePersonName();
  const done = day.tasks.filter((task) => task.done_at).length;
  return (
    <li className="border-t border-line first:border-t-0">
      <details className="p-4 sm:px-6">
        <summary className="cursor-pointer">
          <time dateTime={day.date} className="font-semibold">
            {formatDay(day.date, i18n.language)}
          </time>
          <span className={`ms-3 ${day.closed_at ? "text-good" : "text-soft"}`}>
            {t("tasks.progress", {
              done: formatNumber(done, i18n.language),
              total: formatNumber(day.tasks.length, i18n.language),
            })}
          </span>
        </summary>
        <ul className="mt-3 flex flex-col gap-2">
          {day.tasks.map((task) => (
            <li key={task.id} className="flex items-start gap-2">
              {task.done_at ? (
                <Check aria-hidden className="mt-1 size-4 shrink-0 text-good" />
              ) : (
                <Minus aria-hidden className="mt-1 size-4 shrink-0 text-soft" />
              )}
              <span className="sr-only">{t(task.done_at ? "tasks.wasDone" : "tasks.wasNotDone")}</span>
              <span dir="auto" className={`min-w-0 break-words ${task.done_at ? "" : "text-soft"}`}>
                {task.title}
              </span>
              {team && task.done_by && <bdi className="text-xs text-soft">{personName(task.done_by)}</bdi>}
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

export function TaskHistory({ days }: { days: TaskDay[] }) {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("tasks.history")}</h2>
      {days.length === 0 ? (
        <p className="text-soft">{t("tasks.historyEmpty")}</p>
      ) : (
        <ul className={cardClass}>
          {days.map((day) => (
            <HistoryDay key={day.date} day={day} />
          ))}
        </ul>
      )}
    </section>
  );
}
