"use client";

import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { errorKey } from "@/lib/api";
import { Button } from "./Button";

export const Skeleton = ({ className }: { className: string }) => (
  <span aria-hidden className={`block animate-pulse rounded bg-line ${className}`} />
);

export function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 px-5 py-12 sm:px-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </div>
  );
}

export function ErrorMessage({
  error,
  onRetry,
  retrying,
}: {
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div role="alert">
      <Message title={t("errors.title")}>
        <p className="text-soft">{t(errorKey(error))}</p>
        <Button onClick={onRetry} loading={retrying}>
          {t("common.retry")}
        </Button>
      </Message>
    </div>
  );
}
