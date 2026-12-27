import { useTranslation } from "react-i18next";
import { cardClass } from "@/components/ui/Card";
import { MIN_QUOTES } from "@/lib/constants";
import { formatNumber } from "@/lib/format";
import type { TaskPrice } from "@/types/providers";

const CELL = "px-3 py-3 text-start sm:px-6";

/** What each task costs us, and what to ask for it. */
export function PriceTable({ prices }: { prices: TaskPrice[] }) {
  const { t, i18n } = useTranslation();
  const riyals = (value: number | null) =>
    value === null ? t("prices.none") : t("prices.riyals", { amount: formatNumber(value, i18n.language) });
  return (
    <section className={cardClass}>
      <header className="border-b border-line px-4 py-3 sm:px-6">
        <h2 className="text-lg font-semibold">{t("prices.tableTitle")}</h2>
        <p className="text-soft">
          {t("prices.tableHint", { count: MIN_QUOTES, formatted: formatNumber(MIN_QUOTES, i18n.language) })}
        </p>
      </header>
      <table className="w-full">
        <thead className="text-xs text-soft">
          <tr>
            <th className={CELL}>{t("prices.taskName")}</th>
            <th className={CELL}>{t("prices.quotes")}</th>
            <th className={CELL}>{t("prices.cost")}</th>
            <th className={CELL}>{t("prices.ours")}</th>
          </tr>
        </thead>
        <tbody>
          {prices.map(({ task, quotes, median, ours }) => (
            <tr key={task} className="border-t border-line">
              <th scope="row" className={`${CELL} font-medium`}>
                {t(`prices.task.${task}`)}
              </th>
              <td className={`${CELL} tabular-nums`}>{formatNumber(quotes, i18n.language)}</td>
              <td className={`${CELL} tabular-nums`}>{riyals(median)}</td>
              <td className={`${CELL} font-semibold tabular-nums`}>{riyals(ours)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
