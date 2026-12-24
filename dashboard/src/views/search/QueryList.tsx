"use client";

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { cardClass } from "@/components/ui/Card";
import type { QueryStats } from "@/types";
import { PhraseForm } from "./PhraseForm";
import { QueryRow } from "./QueryRow";
import { usePhraseList } from "./usePhraseList";

export function QueryList({ stats }: { stats: QueryStats[] }) {
  const { t } = useTranslation();
  const phrases = useMemo(() => stats.map((item) => item.query), [stats]);
  const { add, replace, remove, isPending, isRemoving } = usePhraseList("search_queries", phrases);
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section className={`${cardClass} py-4 sm:py-6`}>
      <div className="px-4 sm:px-6">
        <h2 className="text-lg font-semibold">{t("search.queries.title")}</h2>
        <p className="text-soft">{t("search.queries.hint")}</p>
      </div>
      <ul className="my-4 divide-y divide-line border-y border-line">
        {stats.map((item) =>
          item.query === editing ? (
            <li key={item.query} className="px-4 py-4 sm:px-6">
              <PhraseForm
                label={t("search.editField")}
                submitLabel={t("common.save")}
                initial={item.query}
                others={phrases.filter((phrase) => phrase !== item.query)}
                pending={isPending}
                onSubmit={(phrase) => replace(item.query, phrase, () => setEditing(null))}
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <QueryRow
              key={item.query}
              stats={item}
              locked={isPending}
              removing={isRemoving(item.query)}
              onEdit={setEditing}
              onRemove={remove}
            />
          ),
        )}
      </ul>
      <div className="px-4 sm:px-6">
        <PhraseForm
          label={t("search.queries.field")}
          submitLabel={t("search.queries.add")}
          others={phrases}
          pending={isPending && editing === null && !phrases.some(isRemoving)}
          onSubmit={add}
        />
      </div>
    </section>
  );
}
