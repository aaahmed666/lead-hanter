"use client";

import { useTranslation } from "react-i18next";
import { cardClass } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/states";

const ROWS = [0, 1, 2, 3, 4];

export function SearchSkeleton() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("common.loading")}>
      <div className="mb-6 flex flex-col gap-3">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className={`${cardClass} divide-y divide-line`}>
        {ROWS.map((row) => (
          <div key={row} className="flex items-start gap-6 px-4 py-4 sm:px-6">
            <div className="flex flex-1 flex-col gap-3">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
            <Skeleton className="h-10 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}
