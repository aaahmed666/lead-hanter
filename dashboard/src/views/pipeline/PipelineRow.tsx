"use client";

import { BellRing, Check, ExternalLink } from "lucide-react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { ContactBox } from "@/components/ContactBox";
import { LeadBadges } from "@/components/LeadBadges";
import { PlatformIcon } from "@/components/PlatformIcon";
import { AssigneeControl } from "@/components/AssigneeControl";
import { StageControl } from "@/components/StageControl";
import { Button, buttonClass } from "@/components/ui/Button";
import { useSaveLead } from "@/components/useSaveLead";
import { formatAgo } from "@/lib/format";
import { httpsUrl } from "@/lib/url";
import { isTakenByOther } from "@/lib/team";
import { useViewer } from "@/providers/ViewerProvider";
import type { Lead } from "@/types";

/** What the row asks for first: a reminder to the student, or our answer to them. */
export type RowAction = "remind" | "answer";
const ACTIONS = {
  remind: { icon: <BellRing />, label: "pipeline.reminded", toast: "pipeline.remindedToast" },
  answer: { icon: <Check />, label: "pipeline.answered", toast: "pipeline.answeredToast" },
} as const;

/** One student in follow-up. Its button records the same stage again, which restarts the clock. */
export const PipelineRow = memo(function PipelineRow({ lead, action }: { lead: Lead; action?: RowAction }) {
  const { t, i18n } = useTranslation();
  const { save, pending } = useSaveLead(lead);
  const { name: me } = useViewer();
  const url = httpsUrl(lead.url);
  return (
    <li className="flex flex-col gap-3 border-t border-line p-4 first:border-t-0 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex items-center gap-2 font-semibold">
          <PlatformIcon platform={lead.platform} />
          {t(`platform.${lead.platform}`, { defaultValue: lead.platform })}
        </span>
        <LeadBadges lead={lead} />
        {lead.stage_at && (
          <time dateTime={lead.stage_at} className="text-xs text-soft">
            {t("pipeline.since", { ago: formatAgo(lead.stage_at, i18n.language) })}
          </time>
        )}
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className={`${buttonClass("quiet")} sm:ms-auto`}
          >
            <ExternalLink aria-hidden className="rtl:-scale-x-100" />
            {t("leads.open")}
          </a>
        )}
      </div>
      <p dir="auto" className="line-clamp-3 max-w-prose break-words">
        {lead.text}
      </p>
      {lead.note && (
        <p dir="auto" className="max-w-prose border-s-2 border-accent ps-3 break-words whitespace-pre-line">
          {lead.note}
        </p>
      )}
      {lead.contact && <ContactBox lead={lead} contact={lead.contact} />}
      {action && (
        <Button
          variant="primary"
          icon={ACTIONS[action].icon}
          className="self-start"
          disabled={pending !== null || isTakenByOther(lead, me)}
          loading={pending?.status === lead.status}
          onClick={() => void save({ status: lead.status }, t(ACTIONS[action].toast))}
        >
          {t(ACTIONS[action].label)}
        </Button>
      )}
      <AssigneeControl lead={lead} pending={pending} onSave={save} />
      <StageControl lead={lead} pending={pending} onSave={save} locked={isTakenByOther(lead, me)} />
    </li>
  );
});
