"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "@/lib/format";
import type { SearchConfig } from "@/types";
import { PhraseChips } from "./PhraseChips";

/** Universities are searched in turns, so this says how far the rounds have come. */
export function CoverageSection({ config }: { config: SearchConfig }) {
  const { t, i18n } = useTranslation();
  const { coverage, universities } = config;
  const facts = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(coverage.found).map(([university, count]) => [
          university,
          t("search.coverage.found", { count, formatted: formatNumber(count, i18n.language) }),
        ]),
      ),
    [coverage.found, i18n.language, t],
  );
  const format = (value: number) => formatNumber(value, i18n.language);
  const runsLeft = coverage.per_run > 0 ? Math.ceil((coverage.total - coverage.done) / coverage.per_run) : 0;
  return (
    <>
      <PhraseChips list="universities" name="universities" phrases={universities} facts={facts}>
        <div className="flex max-w-prose flex-col gap-2">
          <progress
            className="h-2 w-full accent-accent"
            max={Math.max(coverage.total, 1)}
            value={coverage.done}
            aria-label={t("search.coverage.label")}
          />
          <p>
            {t("search.coverage.progress", { done: format(coverage.done), total: format(coverage.total) })}{" "}
            {runsLeft > 0 &&
              t("search.coverage.remaining", { runs: format(runsLeft), perRun: format(coverage.per_run) })}
          </p>
          <p className="text-soft">
            {t("search.coverage.platforms")} <bdi dir="ltr">{coverage.platforms.join(", ")}</bdi>
          </p>
        </div>
      </PhraseChips>
      <PhraseChips list="coverage_topics" name="topics" phrases={config.coverage_topics} />
      <PhraseChips list="club_keywords" name="clubs" phrases={config.club_keywords} />
    </>
  );
}
