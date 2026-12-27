"use client";

import { ExternalLink } from "lucide-react";
import { useTranslation } from "react-i18next";
import { buttonClass } from "@/components/ui/Button";
import { formatAgo, formatNumber } from "@/lib/format";
import { httpsUrl } from "@/lib/url";
import { usePersonName } from "@/providers/ViewerProvider";
import type { Provider } from "@/types/providers";
import { Conversation } from "./Conversation";
import { ProviderPost } from "./ProviderPost";

function AskedRow({ provider }: { provider: Provider }) {
  const { t, i18n } = useTranslation();
  const personName = usePersonName();
  const { task, asked_at, asked_by, reminded_at, status, price, days } = provider;
  const target = httpsUrl(provider.url);
  const ago = (iso: string) => formatAgo(iso, i18n.language);
  const facts = [
    task && t(`prices.task.${task}`),
    asked_at && asked_by && t("prices.askedBy", { name: personName(asked_by), when: ago(asked_at) }),
    reminded_at && t("prices.remindedWhen", { when: ago(reminded_at) }),
    price !== null && t("prices.riyals", { amount: formatNumber(price, i18n.language) }),
    days !== null && t("prices.inDays", { count: days, formatted: formatNumber(days, i18n.language) }),
  ].filter((fact) => typeof fact === "string");
  return (
    <li className="flex flex-col gap-2 border-t border-line p-4 first:border-t-0 sm:px-6">
      <ProviderPost provider={provider} />
      <Conversation messages={provider.messages} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className={status === "quoted" ? "font-semibold text-good" : "font-semibold"}>
          {t(`prices.status.${status}`)}
        </span>
        {facts.map((fact) => (
          <bdi key={fact} className="text-soft">
            {fact}
          </bdi>
        ))}
        {target && (
          <a
            href={target}
            target="_blank"
            rel="noopener noreferrer"
            className={`${buttonClass("quiet")} ms-auto`}
          >
            <ExternalLink aria-hidden />
            {t("prices.openAd")}
          </a>
        )}
      </div>
    </li>
  );
}

/** Everyone the team wrote to, to follow up with them later. */
export const AskedList = ({ asked }: { asked: Provider[] }) => (
  <ul>
    {asked.map((provider) => (
      <AskedRow key={provider.id} provider={provider} />
    ))}
  </ul>
);
