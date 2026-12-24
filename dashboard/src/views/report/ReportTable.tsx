import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cardClass } from "@/components/ui/Card";
import { formatNumber } from "@/lib/format";
import type { ReportRow } from "@/types";

const COLUMNS = ["found", "contacted", "interested", "clients"] as const;

interface ReportTableProps {
  title: string;
  rows: ReportRow[];
  nameOf: (name: string) => ReactNode;
}

export function ReportTable({ title, rows, nameOf }: ReportTableProps) {
  const { t, i18n } = useTranslation();
  const id = useId();
  return (
    <section className={`${cardClass} overflow-hidden`} aria-labelledby={id}>
      <h2 id={id} className="border-b border-line px-4 py-3 text-lg font-semibold sm:px-6">
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="px-4 py-4 text-soft sm:px-6">{t("report.empty")}</p>
      ) : (
        <table className="w-full table-fixed text-start">
          <thead className="text-xs text-soft">
            <tr>
              <th scope="col" className="w-2/5 px-4 py-2 text-start font-medium sm:w-1/2 sm:px-6">
                {title}
              </th>
              {COLUMNS.map((column) => (
                <th key={column} scope="col" className="px-1 py-2 text-start font-medium break-words">
                  {t(`report.columns.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name} className="border-t border-line">
                <th scope="row" className="px-4 py-3 text-start font-normal break-words sm:px-6">
                  {nameOf(row.name)}
                </th>
                {COLUMNS.map((column) => (
                  <td
                    key={column}
                    className={`px-1 py-3 tabular-nums ${column === "clients" && row.clients ? "font-bold text-good" : ""}`}
                  >
                    {formatNumber(row[column], i18n.language)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
