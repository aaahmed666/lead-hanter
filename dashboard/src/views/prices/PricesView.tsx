"use client";

import { HandCoins } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Card, cardClass } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { ErrorMessage, Skeleton } from "@/components/ui/states";
import { formatNumber } from "@/lib/format";
import { usePrices } from "@/services/prices";
import type { PricesPage } from "@/types/providers";
import { AskCard } from "./AskCard";
import { AskedList } from "./AskedList";
import { PriceTable } from "./PriceTable";
import { WaitingCard } from "./WaitingCard";

function Section({ title, hint, children }: { title: string; hint: string; children?: ReactNode }) {
  return (
    <section className={cardClass}>
      <header className="border-b border-line px-4 py-3 sm:px-6">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="max-w-prose text-soft">{hint}</p>
      </header>
      {children}
    </section>
  );
}

function AskSection({ queue, left_today, new_total }: PricesPage) {
  const { t, i18n } = useTranslation();
  const hint = !new_total
    ? t("prices.askEmpty")
    : !left_today
      ? t("prices.askDone")
      : t("prices.askHint", {
          left: formatNumber(left_today, i18n.language),
          total: formatNumber(new_total, i18n.language),
        });
  return (
    <Section title={t("prices.askTitle")} hint={hint}>
      {queue.length > 0 && (
        <ul>
          {queue.map((provider) => (
            <AskCard key={provider.id} provider={provider} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function PricesSkeleton() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("common.loading")} className="flex flex-col gap-6">
      <Skeleton className="h-12 w-72 max-w-full" />
      <Skeleton className="h-96 w-full rounded-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

export function PricesView() {
  const { t, i18n } = useTranslation();
  const page = usePrices();
  if (page.isPending) return <PricesSkeleton />;
  if (page.isError)
    return (
      <Card>
        <ErrorMessage error={page.error} onRetry={() => void page.refetch()} retrying={page.isFetching} />
      </Card>
    );
  const { prices, due, waiting, asked } = page.data;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<HandCoins />} title={t("prices.title")}>
        <p className="max-w-prose text-soft">{t("prices.intro")}</p>
      </PageHeader>
      <PriceTable prices={prices} />
      {due.length > 0 && (
        <Section title={t("prices.dueTitle")} hint={t("prices.dueHint")}>
          <ul>
            {due.map((provider) => (
              <WaitingCard key={provider.id} provider={provider} due />
            ))}
          </ul>
        </Section>
      )}
      {waiting.length > 0 && (
        <Section title={t("prices.waitingTitle")} hint={t("prices.waitingHint")}>
          <ul>
            {waiting.map((provider) => (
              <WaitingCard key={provider.id} provider={provider} due={false} />
            ))}
          </ul>
        </Section>
      )}
      <AskSection {...page.data} />
      <Section
        title={t("prices.askedTitle")}
        hint={
          asked.length
            ? t("prices.askedHint", {
                count: asked.length,
                formatted: formatNumber(asked.length, i18n.language),
              })
            : t("prices.askedEmpty")
        }
      >
        {asked.length > 0 && <AskedList asked={asked} />}
      </Section>
    </div>
  );
}
