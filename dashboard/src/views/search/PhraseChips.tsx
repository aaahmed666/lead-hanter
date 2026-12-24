"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import type { PhraseList } from "@/types";
import { PhraseForm } from "./PhraseForm";
import { usePhraseList } from "./usePhraseList";

interface PhraseChipsProps {
  list: PhraseList;
  name: "keywords" | "exclude" | "topics" | "clubs" | "universities";
  phrases: string[];
  /** A short fact shown after a phrase. */
  facts?: Record<string, string>;
  children?: ReactNode;
}

export function PhraseChips({ list, name, phrases, facts, children }: PhraseChipsProps) {
  const { t } = useTranslation();
  const { add, remove, isPending, isRemoving } = usePhraseList(list, phrases);
  return (
    <section className={`${cardClass} flex flex-col gap-4 p-4 sm:p-6`}>
      <div>
        <h2 className="text-lg font-semibold">{t(`search.${name}.title`)}</h2>
        <p className="text-soft">{t(`search.${name}.hint`)}</p>
      </div>
      {children}
      {phrases.length === 0 && <p>{t("search.emptyList")}</p>}
      <ul className="flex flex-wrap gap-2">
        {phrases.map((phrase) => (
          <li key={phrase} className="flex max-w-full items-center rounded-lg bg-muted ps-3">
            <bdi className="min-w-0 break-words">{phrase}</bdi>
            {facts?.[phrase] && <span className="ms-2 shrink-0 text-xs text-good">{facts[phrase]}</span>}
            <Button
              variant="quiet"
              icon={<X />}
              disabled={isPending}
              loading={isRemoving(phrase)}
              aria-label={t("search.remove", { phrase })}
              onClick={() => remove(phrase)}
            />
          </li>
        ))}
      </ul>
      <PhraseForm
        label={t(`search.${name}.field`)}
        submitLabel={t(`search.${name}.add`)}
        others={phrases}
        pending={isPending && !phrases.some(isRemoving)}
        onSubmit={add}
      />
    </section>
  );
}
