"use client";

import { Search } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { RunCommand } from "@/components/RunCommand";
import { SearchNow } from "@/components/SearchNow";
import { Card, cardClass } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { ErrorMessage } from "@/components/ui/states";
import { adviseQuery, NEEDS_ATTENTION } from "@/lib/advice";
import { formatNumber } from "@/lib/format";
import { useSearchConfig } from "@/services/searchConfig";
import { AutomationCard } from "./AutomationCard";
import { CoverageSection } from "./CoverageSection";
import { PhraseChips } from "./PhraseChips";
import { QueryList } from "./QueryList";
import { SearchSkeleton } from "./SearchSkeleton";

export function SearchView() {
  const { t, i18n } = useTranslation();
  const config = useSearchConfig();
  const attention = useMemo(
    () => config.data?.stats.filter((stats) => NEEDS_ATTENTION.has(adviseQuery(stats))).length ?? 0,
    [config.data],
  );

  if (config.isPending) return <SearchSkeleton />;
  if (config.isError)
    return (
      <Card>
        <ErrorMessage
          error={config.error}
          onRetry={() => void config.refetch()}
          retrying={config.isFetching}
        />
      </Card>
    );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<Search />} title={t("search.title")}>
        <p className="max-w-prose text-soft">
          {t("search.intro")}{" "}
          {t("search.attention", { count: attention, formatted: formatNumber(attention, i18n.language) })}
        </p>
      </PageHeader>
      <AutomationCard />
      <QueryList stats={config.data.stats} />
      <CoverageSection config={config.data} />
      <PhraseChips list="keywords" name="keywords" phrases={config.data.keywords} />
      <PhraseChips list="exclude_keywords" name="exclude" phrases={config.data.exclude_keywords} />
      <section className={`${cardClass} flex flex-col gap-3 p-4 sm:p-6`}>
        <h2 className="text-lg font-semibold">{t("search.run.title")}</h2>
        <SearchNow />
        <p className="text-soft">{t("search.run.hint")}</p>
        <RunCommand />
      </section>
    </div>
  );
}
