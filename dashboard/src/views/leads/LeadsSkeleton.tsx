"use client";

import { useTranslation } from "react-i18next";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/states";

const ROWS = [0, 1, 2];

export function LeadsSkeleton() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("common.loading")} className="flex flex-col gap-6">
      <div className="flex gap-4">
        <Skeleton className="size-12 rounded-xl" />
        <div className="flex flex-1 flex-col gap-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
      </div>
      <Card className="flex flex-wrap gap-6 p-4 sm:p-6">
        <Skeleton className="h-10 w-full sm:w-96" />
        <Skeleton className="h-10 w-full sm:w-72" />
      </Card>
      <Skeleton className="h-13 w-full rounded-xl" />
      {ROWS.map((row) => (
        <Card key={row}>
          <div className="border-b border-line px-4 py-4 sm:px-6">
            <Skeleton className="h-5 w-3/5" />
          </div>
          <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <Skeleton className="h-64 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        </Card>
      ))}
    </div>
  );
}
