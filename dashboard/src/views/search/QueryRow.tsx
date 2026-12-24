"use client";

import { Pencil, Trash2 } from "lucide-react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { QueryText } from "@/components/QueryText";
import { Button } from "@/components/ui/Button";
import { adviseQuery, NEEDS_ATTENTION } from "@/lib/advice";
import { formatAgo, formatNumber } from "@/lib/format";
import type { QueryStats } from "@/types";

interface QueryRowProps {
  stats: QueryStats;
  locked: boolean;
  removing: boolean;
  onEdit: (query: string) => void;
  onRemove: (query: string) => void;
}

export const QueryRow = memo(function QueryRow({ stats, locked, removing, onEdit, onRemove }: QueryRowProps) {
  const { t, i18n } = useTranslation();
  const advice = adviseQuery(stats);
  const tone = advice === "good" ? "text-good" : NEEDS_ATTENTION.has(advice) ? "text-warn" : "text-ink";
  const format = (value: number) => formatNumber(value, i18n.language);
  const run = stats.last_run?.status === "ok" ? stats.last_run : null;
  return (
    <li className="flex items-start gap-2 px-4 py-4 sm:gap-6 sm:px-6">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-medium break-words">
          <QueryText query={stats.query} />
        </p>
        <p>
          <strong className={`font-semibold ${tone}`}>{t(`search.advice.${advice}`)}.</strong>{" "}
          {t(`search.adviceHint.${advice}`)}
        </p>
        <p className="text-xs text-soft">
          {run &&
            t("search.lastRun", {
              ago: formatAgo(run.run_at, i18n.language),
              found: format(run.found),
              relevant: format(run.relevant),
              ads: format(run.ads),
            })}{" "}
          {stats.leads > 0 && t("search.ratings", { leads: format(stats.leads), good: format(stats.good) })}
        </p>
      </div>
      <div className="flex">
        <Button
          variant="quiet"
          icon={<Pencil />}
          disabled={locked}
          aria-label={t("search.edit", { phrase: stats.query })}
          onClick={() => onEdit(stats.query)}
        />
        <Button
          variant="quiet"
          icon={<Trash2 />}
          disabled={locked}
          loading={removing}
          aria-label={t("search.remove", { phrase: stats.query })}
          onClick={() => onRemove(stats.query)}
        />
      </div>
    </li>
  );
});
