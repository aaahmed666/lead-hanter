"use client";

import { ListTodo } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { buttonClass } from "@/components/ui/Button";
import { Card, cardClass } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { ErrorMessage, Message, Skeleton } from "@/components/ui/states";
import { formatNumber } from "@/lib/format";
import { usePipeline } from "@/services/leads";
import { STAGES, type Lead } from "@/types";
import { PipelineRow, type RowAction } from "./PipelineRow";

const SKELETON_ROWS = [0, 1, 2];

function PipelineSkeleton() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("common.loading")} className="flex flex-col gap-6">
      <Skeleton className="h-12 w-72 max-w-full" />
      {SKELETON_ROWS.map((row) => (
        <Card key={row} className="flex flex-col gap-4 p-4 sm:p-6">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-16 w-full" />
        </Card>
      ))}
    </div>
  );
}

interface StageSectionProps {
  title: string;
  hint?: string;
  leads: Lead[];
  action?: RowAction;
}

function StageSection({ title, hint, leads, action }: StageSectionProps) {
  const { t, i18n } = useTranslation();
  return (
    <section className={cardClass}>
      <header className="border-b border-line px-4 py-3 sm:px-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          {title}
          <span className="text-sm font-normal text-soft tabular-nums">
            {formatNumber(leads.length, i18n.language)}
          </span>
        </h2>
        {hint && <p className="text-soft">{hint}</p>}
      </header>
      {leads.length ? (
        <ul>
          {leads.map((lead) => (
            <PipelineRow key={lead.id} lead={lead} action={action} />
          ))}
        </ul>
      ) : (
        <p className="px-4 py-4 text-soft sm:px-6">{t("pipeline.empty")}</p>
      )}
    </section>
  );
}

export function PipelineView() {
  const { t } = useTranslation();
  const pipeline = usePipeline();

  if (pipeline.isPending) return <PipelineSkeleton />;
  if (pipeline.isError)
    return (
      <Card>
        <ErrorMessage
          error={pipeline.error}
          onRetry={() => void pipeline.refetch()}
          retrying={pipeline.isFetching}
        />
      </Card>
    );
  const { waiting, due, stages } = pipeline.data;
  const isEmpty = !waiting.length && !due.length && STAGES.every((stage) => !stages[stage].length);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<ListTodo />} title={t("pipeline.title")}>
        <p className="max-w-prose text-soft">{t("pipeline.intro")}</p>
      </PageHeader>
      {isEmpty ? (
        <Card>
          <Message title={t("pipeline.emptyAll")}>
            <p className="max-w-prose text-soft">{t("pipeline.emptyAllHint")}</p>
            <Link href="/today" className={buttonClass("primary")}>
              {t("pipeline.openToday")}
            </Link>
          </Message>
        </Card>
      ) : (
        <>
          {waiting.length > 0 && (
            <StageSection
              title={t("pipeline.waiting")}
              hint={t("pipeline.waitingHint")}
              leads={waiting}
              action="answer"
            />
          )}
          {due.length > 0 && (
            <StageSection
              title={t("pipeline.due")}
              hint={t("pipeline.dueHint")}
              leads={due}
              action="remind"
            />
          )}
          {STAGES.map((stage) => (
            <StageSection key={stage} title={t(`stage.${stage}`)} leads={stages[stage]} />
          ))}
        </>
      )}
    </div>
  );
}
