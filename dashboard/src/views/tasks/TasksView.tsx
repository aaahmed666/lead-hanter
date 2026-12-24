"use client";

import { ListChecks } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Card, cardClass } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { ErrorMessage, Skeleton } from "@/components/ui/states";
import { formatDay, formatNumber } from "@/lib/format";
import { useTasks } from "@/services/tasks";
import type { TaskDay } from "@/types";
import { TaskForm } from "./TaskForm";
import { TaskHistory } from "./TaskHistory";
import { TaskRow } from "./TaskRow";

function Today({ day }: { day: TaskDay }) {
  const { t, i18n } = useTranslation();
  const done = day.tasks.filter((task) => task.done_at).length;
  // Finished tasks sink, so what is left stays on top.
  const tasks = useMemo(
    () => [...day.tasks].sort((a, b) => Number(a.done_at !== null) - Number(b.done_at !== null)),
    [day.tasks],
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{formatDay(day.date, i18n.language)}</h2>
        <p role="status" className={day.closed_at ? "font-semibold text-good" : "text-soft"}>
          {day.closed_at
            ? t("tasks.closed")
            : t("tasks.progress", {
                done: formatNumber(done, i18n.language),
                total: formatNumber(day.tasks.length, i18n.language),
              })}
        </p>
      </div>
      <ul className={cardClass}>
        {tasks.map((task) => (
          <TaskRow key={task.id} task={task} />
        ))}
      </ul>
      <TaskForm />
    </section>
  );
}

export function TasksView() {
  const { t } = useTranslation();
  const board = useTasks();
  return (
    <div className="flex flex-col gap-8">
      <PageHeader icon={<ListChecks />} title={t("tasks.title")}>
        <p className="max-w-prose text-soft">{t("tasks.intro")}</p>
      </PageHeader>
      {board.data ? (
        <>
          <Today day={board.data.today} />
          <TaskHistory days={board.data.history} />
        </>
      ) : board.isError ? (
        <Card>
          <ErrorMessage
            error={board.error}
            onRetry={() => void board.refetch()}
            retrying={board.isFetching}
          />
        </Card>
      ) : (
        <Skeleton className="h-96 w-full rounded-xl" />
      )}
    </div>
  );
}
