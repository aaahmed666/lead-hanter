"use client";

import { Sun } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { SearchNow } from "@/components/SearchNow";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { ErrorMessage, Message } from "@/components/ui/states";
import { formatNumber } from "@/lib/format";
import { useToday } from "@/services/leads";
import { useMatcher } from "@/services/searchConfig";
import { LeadCard } from "@/views/leads/LeadCard";
import { LeadsSkeleton } from "@/views/leads/LeadsSkeleton";
import { QuickAddForm } from "./QuickAddForm";

export function TodayView() {
  const { t, i18n } = useTranslation();
  const today = useToday();
  const matcher = useMatcher();

  if (today.isPending) return <LeadsSkeleton />;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<Sun />} title={t("today.title")}>
        <p className="max-w-prose text-soft">{t("today.intro")}</p>
      </PageHeader>
      {today.data && today.data.due > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
          <p className="font-semibold">
            {t("today.due", {
              count: today.data.due,
              formatted: formatNumber(today.data.due, i18n.language),
            })}
          </p>
          <Link href="/pipeline" className={buttonClass("outline")}>
            {t("today.openPipeline")}
          </Link>
        </Card>
      )}
      <SearchNow />
      <QuickAddForm />
      {today.isError ? (
        <Card>
          <ErrorMessage
            error={today.error}
            onRetry={() => void today.refetch()}
            retrying={today.isFetching}
          />
        </Card>
      ) : today.data.items.length === 0 ? (
        <Card>
          <Message title={t("today.empty")}>
            <p className="text-soft">{t("today.emptyHint")}</p>
          </Message>
        </Card>
      ) : (
        <ul className="flex flex-col gap-6">
          {today.data.items.map((lead) => (
            <LeadCard key={lead.id} lead={lead} matcher={matcher} />
          ))}
        </ul>
      )}
    </div>
  );
}
