"use client";

import { ChartColumn } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { PlatformIcon } from "@/components/PlatformIcon";
import { QueryText } from "@/components/QueryText";
import { Card } from "@/components/ui/Card";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup";
import { PageHeader } from "@/components/ui/PageHeader";
import { ErrorMessage, Skeleton } from "@/components/ui/states";
import { REPORT_PERIODS } from "@/lib/report";
import { usePersonName, useViewer } from "@/providers/ViewerProvider";
import { useReport } from "@/services/leads";
import type { ReportPeriod } from "@/types";
import { ReportTable } from "./ReportTable";

const SKELETONS = [0, 1, 2];

export function ReportView() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<ReportPeriod>("7");
  const report = useReport(period);
  const { team } = useViewer();
  const personName = usePersonName();
  const periods = useMemo(
    () => REPORT_PERIODS.map((value) => ({ value, label: t(`report.period.${value}`) })),
    [t],
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<ChartColumn />} title={t("report.title")}>
        <p className="max-w-prose text-soft">{t("report.intro")}</p>
      </PageHeader>
      <ChoiceGroup label={t("report.period.label")} value={period} options={periods} onChange={setPeriod} />
      {report.isPending ? (
        <div role="status" aria-label={t("common.loading")} className="flex flex-col gap-6">
          {SKELETONS.map((row) => (
            <Skeleton key={row} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : report.isError ? (
        <Card>
          <ErrorMessage
            error={report.error}
            onRetry={() => void report.refetch()}
            retrying={report.isFetching}
          />
        </Card>
      ) : (
        <div aria-busy={report.isPlaceholderData} className="flex flex-col gap-6 aria-busy:opacity-60">
          <ReportTable
            title={t("report.total")}
            rows={[report.data.total]}
            nameOf={() => t(`report.period.${period}`)}
          />
          {team && (
            <ReportTable
              title={t("report.people")}
              rows={report.data.people}
              nameOf={(name) => <bdi>{personName(name)}</bdi>}
            />
          )}
          <ReportTable
            title={t("report.platforms")}
            rows={report.data.platforms}
            nameOf={(name) => (
              <span className="inline-flex items-center gap-2">
                <PlatformIcon platform={name} />
                {t(`platform.${name}`, { defaultValue: name })}
              </span>
            )}
          />
          <ReportTable
            title={t("report.groups")}
            rows={report.data.groups}
            nameOf={(name) => <bdi>{name}</bdi>}
          />
          <ReportTable
            title={t("report.queries")}
            rows={report.data.queries}
            nameOf={(name) =>
              name === "manual" || name === "site" ? t(`report.${name}`) : <QueryText query={name} />
            }
          />
        </div>
      )}
    </div>
  );
}
