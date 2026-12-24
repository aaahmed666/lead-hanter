import { useTranslation } from "react-i18next";
import { isAbroad } from "@/lib/leads";
import type { Lead } from "@/types";

export const badgeClass = "rounded-full px-2.5 py-0.5 text-xs font-semibold";

/** What the student needs, then where and what they study when the post says so. */
export function LeadBadges({ lead }: { lead: Lead }) {
  const { t } = useTranslation();
  const details = [
    lead.university,
    lead.specialty && t(`specialty.${lead.specialty}`, { defaultValue: lead.specialty }),
    isAbroad(lead) && t(`leads.country.${lead.country}`),
  ].filter(Boolean);
  return (
    <>
      <span className={`${badgeClass} bg-accent-soft text-accent`}>
        {lead.service ? t(`service.${lead.service}`) : t(`intent.${lead.intent}`)}
      </span>
      {details.map((detail) => (
        <span key={String(detail)} className={`${badgeClass} bg-muted text-ink`}>
          {detail}
        </span>
      ))}
    </>
  );
}
