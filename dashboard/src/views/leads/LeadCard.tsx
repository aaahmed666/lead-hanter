"use client";

import { ExternalLink } from "lucide-react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { PlatformIcon } from "@/components/PlatformIcon";
import { badgeClass, LeadBadges } from "@/components/LeadBadges";
import { QueryText } from "@/components/QueryText";
import { buttonClass } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { formatAgo, formatDate } from "@/lib/format";
import { isFresh, leadDate } from "@/lib/leads";
import { httpsUrl } from "@/lib/url";
import type { Lead } from "@/types";
import { ContactBox } from "@/components/ContactBox";
import { LeadReview } from "./LeadReview";
import { OriginalPost } from "./OriginalPost";
import { ReplySuggestion } from "./ReplySuggestion";

function CardHeader({ lead, url }: { lead: Lead; url: string | null }) {
  const { t, i18n } = useTranslation();
  const iso = leadDate(lead);
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 sm:px-6">
      <span className="flex items-center gap-2 font-semibold">
        <PlatformIcon platform={lead.platform} />
        {t(`platform.${lead.platform}`, { defaultValue: lead.platform })}
      </span>
      <span className={`${badgeClass} ${isFresh(lead) ? "bg-good-soft text-good" : "bg-muted text-soft"}`}>
        {lead.published_at ? formatAgo(iso, i18n.language) : t("leads.unknownDate")}
      </span>
      <LeadBadges lead={lead} />
      {(lead.availability === "gone" || lead.availability === "private") && (
        <strong className="text-xs font-semibold text-warn">
          {t(`leads.availability.${lead.availability}`)}
        </strong>
      )}
      <time dateTime={iso} className="text-xs text-soft">
        {t(lead.published_at ? "leads.published" : "leads.collected", {
          date: formatDate(iso, i18n.language),
        })}
      </time>
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={`${buttonClass("outline")} w-full sm:ms-auto sm:w-auto`}
        >
          <ExternalLink aria-hidden className="rtl:-scale-x-100" />
          {t("leads.open")}
        </a>
      )}
    </header>
  );
}

export const LeadCard = memo(function LeadCard({ lead, matcher }: { lead: Lead; matcher: RegExp | null }) {
  const { t } = useTranslation();
  const canReply = lead.availability !== "gone" && lead.availability !== "private";
  return (
    <li>
      <article className={cardClass}>
        <CardHeader lead={lead} url={httpsUrl(lead.url)} />
        <div
          className={`grid grid-cols-[minmax(0,1fr)] gap-6 p-4 sm:p-6 ${canReply ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}
        >
          <OriginalPost lead={lead} matcher={matcher} />
          {canReply && <ReplySuggestion lead={lead} />}
        </div>
        <footer className="flex flex-col gap-3 border-t border-line px-4 py-4 sm:px-6">
          {lead.contact && <ContactBox lead={lead} contact={lead.contact} />}
          <LeadReview lead={lead} />
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft">
            <span>{t("leads.score", { score: lead.score })}</span>
            {lead.query && (
              <span className="min-w-0 break-words">
                {lead.query === "manual" || lead.query === "site" ? (
                  t(`leads.source.${lead.query}`)
                ) : (
                  <>
                    {t("leads.foundBy")} <QueryText query={lead.query} />
                  </>
                )}
              </span>
            )}
          </p>
        </footer>
      </article>
    </li>
  );
});
