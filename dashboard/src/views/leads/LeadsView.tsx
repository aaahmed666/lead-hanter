"use client";

import { Inbox } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { SearchNow } from "@/components/SearchNow";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { tabId } from "@/components/ui/Tabs";
import { ErrorMessage, Message } from "@/components/ui/states";
import { formatAgo, formatNumber } from "@/lib/format";
import { DEFAULT_FILTERS, filtersToQuery, parseFilters } from "@/lib/leads";
import { useLeads } from "@/services/leads";
import { useMatcher } from "@/services/searchConfig";
import type { LeadFilters as Filters, LeadsPage } from "@/types";
import { LeadFilters } from "./LeadFilters";
import { LeadCard } from "./LeadCard";
import { LeadsSkeleton } from "./LeadsSkeleton";
import { Pagination } from "./Pagination";
import { PlatformTabs } from "./PlatformTabs";

const NO_COUNTS: Record<string, number> = {};
const NONE: string[] = [];
const PANEL_ID = "leads-panel";

function Summary({ summary }: { summary: LeadsPage["summary"] }) {
  const { t, i18n } = useTranslation();
  const newest = summary.newest_at ? formatAgo(summary.newest_at, i18n.language) : t("leads.unknownDate");
  return (
    <p className="text-soft">
      {t("leads.summary", {
        count: summary.total,
        formatted: formatNumber(summary.total, i18n.language),
        newest,
      })}{" "}
      {summary.total > 0 && summary.last_week === 0 && t("leads.stale")}
    </p>
  );
}

export function LeadsView() {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = useMemo(() => parseFilters(new URLSearchParams(params)), [params]);
  const leads = useLeads(filters);
  const matcher = useMatcher();

  const setFilters = useCallback(
    (change: Partial<Filters>) => {
      const query = filtersToQuery({ ...filters, page: 1, ...change });
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [filters, pathname, router],
  );

  if (leads.isPending) return <LeadsSkeleton />;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<Inbox />} title={t("leads.title")}>
        {leads.data && <Summary summary={leads.data.summary} />}
      </PageHeader>
      <SearchNow />
      <LeadFilters
        filters={filters}
        universities={leads.data?.universities ?? NONE}
        specialties={leads.data?.specialties ?? NONE}
        onChange={setFilters}
      />
      <PlatformTabs
        value={filters.platform}
        counts={leads.data?.platform_counts ?? NO_COUNTS}
        panelId={PANEL_ID}
        onChange={(platform) => setFilters({ platform })}
      />
      <div id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(PANEL_ID, filters.platform)}>
        {leads.isError ? (
          <Card>
            <ErrorMessage
              error={leads.error}
              onRetry={() => void leads.refetch()}
              retrying={leads.isFetching}
            />
          </Card>
        ) : leads.data.summary.total === 0 && leads.data.total === 0 && filters.kind === "all" ? (
          <Card>
            <Message title={t("leads.empty.none")}>
              <p className="text-soft">{t("leads.empty.noneHint")}</p>
            </Message>
          </Card>
        ) : leads.data.total === 0 ? (
          <Card>
            <Message title={t("leads.empty.filtered")}>
              <p className="text-soft">
                {t(filters.platform === "youtube" ? "leads.empty.youtubeHint" : "leads.empty.filteredHint")}
              </p>
              <Button onClick={() => setFilters({ ...DEFAULT_FILTERS, kind: "all", view: "all" })}>
                {t("leads.empty.clear")}
              </Button>
            </Message>
          </Card>
        ) : (
          <ul aria-busy={leads.isPlaceholderData} className="flex flex-col gap-6 aria-busy:opacity-60">
            {leads.data.items.map((lead) => (
              <LeadCard key={lead.id} lead={lead} matcher={matcher} />
            ))}
          </ul>
        )}
      </div>
      {leads.data && <Pagination page={leads.data} onChange={(page) => setFilters({ page })} />}
    </div>
  );
}
