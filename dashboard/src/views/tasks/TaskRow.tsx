"use client";

import { Trash2 } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { errorKey } from "@/lib/api";
import { usePersonName, useViewer } from "@/providers/ViewerProvider";
import { useMarkTask, useRemoveTask } from "@/services/tasks";
import type { DailyTask } from "@/types";

/** One task with all it needs. */
export function TaskRow({ task }: { task: DailyTask }) {
  const { t } = useTranslation();
  const id = useId();
  const { team } = useViewer();
  const personName = usePersonName();
  const mark = useMarkTask();
  const remove = useRemoveTask();
  const onError = (error: unknown) => toast.error(t(errorKey(error)));
  const isDone = task.done_at !== null;

  return (
    <li className="flex items-start gap-3 border-t border-line p-4 first:border-t-0 sm:px-6">
      <input
        id={id}
        type="checkbox"
        checked={mark.isPending ? mark.variables.done : isDone}
        disabled={mark.isPending}
        onChange={(event) => mark.mutate({ id: task.id, done: event.target.checked }, { onError })}
        className="mt-1 size-5 shrink-0 accent-accent"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <label htmlFor={id} dir="auto" className={`font-semibold break-words ${isDone ? "text-soft" : ""}`}>
          {task.title}
        </label>
        <p className="text-xs text-soft">
          {t(`tasks.kind.${task.kind}`)}
          {isDone && team && task.done_by && (
            <bdi className="ms-3 text-good">{t("tasks.doneBy", { name: personName(task.done_by) })}</bdi>
          )}
        </p>
        {!isDone && task.steps.length > 0 && (
          <ul dir="auto" className="list-disc ps-5 text-soft">
            {task.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        )}
      </div>
      {task.kind === "custom" && (
        <Button
          variant="quiet"
          icon={<Trash2 />}
          loading={remove.isPending}
          aria-label={t("tasks.remove", { title: task.title })}
          onClick={() => remove.mutate({ id: task.id }, { onError })}
        />
      )}
    </li>
  );
}
