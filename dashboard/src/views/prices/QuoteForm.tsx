"use client";

import { Save } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { LIMITS, MAX_PRICE, MAX_TASK_DAYS } from "@/lib/constants";
import { readAnswer } from "@/lib/pricing";

const FIELD = "min-h-10 rounded-lg border border-line bg-sheet px-3 aria-invalid:border-warn";
const toText = (value: number | null) => (value === null ? "" : String(value));
const isIn = (value: number, max: number) => value > 0 && value <= max;

interface QuoteFormProps {
  /** Their answer, when it was pasted in Telegram. */
  answer: string;
  saving: boolean;
  onSave: (quote: { price: number; days: number | null; answer?: string }) => void;
}

/** Paste the answer: the price and the days are read from it, and the user checks them before saving. */
export function QuoteForm({ answer, saving, onSave }: QuoteFormProps) {
  const { t } = useTranslation();
  const id = useId();
  const priceField = useRef<HTMLInputElement>(null);
  const answerField = useRef<HTMLTextAreaElement>(null);
  const [price, setPrice] = useState(() => toText(readAnswer(answer).price));
  const [days, setDays] = useState(() => toText(readAnswer(answer).days));
  const [invalid, setInvalid] = useState(false);

  const read = (pasted: string) => {
    const found = readAnswer(pasted);
    if (found.price !== null) setPrice(toText(found.price));
    if (found.days !== null) setDays(toText(found.days));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const quote = { price: Number(price), days: days ? Number(days) : null };
    const isValid = isIn(quote.price, MAX_PRICE) && (quote.days === null || isIn(quote.days, MAX_TASK_DAYS));
    setInvalid(!isValid);
    // What came from Telegram is in the conversation already.
    const pasted = answerField.current?.value.trim();
    if (isValid) onSave({ ...quote, answer: pasted && pasted !== answer ? pasted : undefined });
    else priceField.current?.focus();
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <label htmlFor={`${id}-answer`}>{t("prices.answer")}</label>
      <textarea
        ref={answerField}
        id={`${id}-answer`}
        dir="auto"
        rows={2}
        maxLength={LIMITS.POST}
        defaultValue={answer}
        onChange={(event) => read(event.target.value)}
        className="w-full rounded-lg border border-line bg-sheet p-3"
      />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-price`}>{t("prices.price")}</label>
          <input
            ref={priceField}
            id={`${id}-price`}
            dir="ltr"
            inputMode="decimal"
            value={price}
            aria-invalid={invalid}
            aria-describedby={invalid ? `${id}-error` : undefined}
            onChange={(event) => setPrice(event.target.value)}
            className={`${FIELD} w-32`}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-days`}>{t("prices.days")}</label>
          <input
            id={`${id}-days`}
            dir="ltr"
            inputMode="decimal"
            value={days}
            onChange={(event) => setDays(event.target.value)}
            className={`${FIELD} w-24`}
          />
        </div>
        <Button type="submit" icon={<Save />} loading={saving}>
          {t("prices.savePrice")}
        </Button>
      </div>
      {invalid && (
        <p id={`${id}-error`} role="alert" className="text-warn">
          {t("errors.invalid_price")}
        </p>
      )}
    </form>
  );
}
