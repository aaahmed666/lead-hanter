"use client";

import { BadgeCheck, CheckCheck, CircleSlash, Handshake, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button, pressedClass } from "@/components/ui/Button";
import type { SaveLead } from "@/components/useSaveLead";
import { STAGES, type Lead, type LeadPatch, type Stage } from "@/types";

const CHOICES = [...STAGES, "ignored"] as const;
const ICONS: Record<Stage | "ignored", ReactNode> = {
  replied: <CheckCheck />,
  interested: <Sparkles />,
  agreed: <Handshake />,
  done: <BadgeCheck />,
  ignored: <CircleSlash />,
};

interface StageControlProps {
  lead: Lead;
  pending: LeadPatch | null;
  onSave: SaveLead;
  /** Someone else writes to this student. */
  locked?: boolean;
}

/** Pressing the current stage again takes the student out of follow-up. */
export function StageControl({ lead, pending, onSave, locked = false }: StageControlProps) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t("stage.label")} className="flex flex-wrap items-center gap-2">
      {CHOICES.map((stage) => (
        <Button
          key={stage}
          icon={ICONS[stage]}
          className={pressedClass}
          aria-pressed={lead.status === stage}
          disabled={locked || pending !== null}
          loading={pending?.status === stage}
          onClick={() => void onSave({ status: lead.status === stage ? "reviewed" : stage })}
        >
          {t(`stage.${stage}`)}
        </Button>
      ))}
    </div>
  );
}
