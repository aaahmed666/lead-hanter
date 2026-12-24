"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { checkPhrase, type PhraseError } from "@/lib/phrases";

interface PhraseFormProps {
  label: string;
  submitLabel: string;
  initial?: string;
  others: string[];
  pending: boolean;
  onSubmit: (phrase: string, done: () => void) => void;
  onCancel?: () => void;
}

export function PhraseForm({
  label,
  submitLabel,
  initial = "",
  others,
  pending,
  onSubmit,
  onCancel,
}: PhraseFormProps) {
  const { t } = useTranslation();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<PhraseError | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problem = checkPhrase(value, others);
    setError(problem);
    if (problem) input.current?.focus();
    else onSubmit(value.trim(), () => setValue(""));
  };

  return (
    <form noValidate onSubmit={submit} className="flex w-full max-w-xl flex-col gap-1">
      <label htmlFor={id} className="text-xs text-soft">
        {label}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          id={id}
          dir="auto"
          required
          autoFocus={Boolean(onCancel)}
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          className="min-h-10 w-full min-w-0 rounded-md border border-line bg-sheet px-3 aria-invalid:border-warn sm:w-auto sm:flex-1"
        />
        <Button type="submit" variant={onCancel ? "primary" : "outline"} loading={pending}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="quiet" disabled={pending} onClick={onCancel}>
            {t("common.cancel")}
          </Button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-warn">
          {t(`search.formError.${error}`)}
        </p>
      )}
    </form>
  );
}
