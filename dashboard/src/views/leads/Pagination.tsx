"use client";

import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { formatNumber } from "@/lib/format";
import type { LeadsPage } from "@/types";

export function Pagination({
  page: { page, page_size, total },
  onChange,
}: {
  page: LeadsPage;
  onChange: (page: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const pages = Math.ceil(total / page_size);
  if (pages <= 1) return null;
  const format = (value: number) => formatNumber(value, i18n.language);
  return (
    <nav aria-label={t("leads.pages.label")} className="flex items-center justify-center gap-3">
      <Button disabled={page <= 1} onClick={() => onChange(page - 1)}>
        {t("leads.pages.previous")}
      </Button>
      <span>{t("leads.pages.position", { page: format(page), pages: format(pages) })}</span>
      <Button disabled={page >= pages} onClick={() => onChange(page + 1)}>
        {t("leads.pages.next")}
      </Button>
    </nav>
  );
}
