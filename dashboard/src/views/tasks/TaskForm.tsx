"use client";

import { Plus } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { errorKey } from "@/lib/api";
import { LIMITS } from "@/lib/constants";
import { useAddTask } from "@/services/tasks";

export function TaskForm() {
  const { t } = useTranslation();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const add = useAddTask();

  const fail = (message: string) => {
    setError(message);
    field.current?.focus();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (add.isPending) return;
    if (!title.trim()) return fail(t("errors.invalid_task"));
    setError(null);
    add.mutate({ title }, { onSuccess: () => setTitle(""), onError: (reason) => fail(t(errorKey(reason))) });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <label htmlFor={id}>{t("tasks.add")}</label>
      <div className="flex flex-wrap gap-2">
        <input
          ref={field}
          id={id}
          dir="auto"
          value={title}
          maxLength={LIMITS.TASK}
          aria-invalid={error !== null}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => setTitle(event.target.value)}
          className="min-h-10 min-w-0 flex-1 rounded-lg border border-line bg-sheet px-3 aria-invalid:border-warn"
        />
        <Button type="submit" icon={<Plus />} loading={add.isPending}>
          {t("tasks.addAction")}
        </Button>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-warn">
          {error}
        </p>
      )}
    </form>
  );
}
