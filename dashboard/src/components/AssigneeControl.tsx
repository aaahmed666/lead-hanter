"use client";

import { Hand, Undo2, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import type { SaveLead } from "@/components/useSaveLead";
import { isTakenByOther } from "@/lib/team";
import { usePersonName, useViewer } from "@/providers/ViewerProvider";
import type { Lead, LeadPatch } from "@/types";

interface AssigneeControlProps {
  lead: Lead;
  pending: LeadPatch | null;
  onSave: SaveLead;
}

/** Who answers this student, so two people never write to the same one. Hidden from someone who works alone. */
export function AssigneeControl({ lead, pending, onSave }: AssigneeControlProps) {
  const { t } = useTranslation();
  const { name, owner, team } = useViewer();
  const personName = usePersonName();
  const { assignee } = lead;
  if (!team) return null;

  const isOthers = isTakenByOther(lead, name);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {assignee && (
        <span
          className={`flex min-h-10 items-center gap-2 rounded-lg px-3 font-semibold ${isOthers ? "bg-muted text-ink" : "bg-good-soft text-good"}`}
        >
          <UserRound aria-hidden className="size-4" />
          <bdi>{t("team.takenBy", { name: personName(assignee) })}</bdi>
        </span>
      )}
      {!assignee && (
        <Button
          icon={<Hand />}
          disabled={pending !== null}
          loading={pending?.claim === true}
          onClick={() => void onSave({ claim: true }, t("team.taken"))}
        >
          {t("team.take")}
        </Button>
      )}
      {assignee && (!isOthers || owner) && (
        <Button
          variant="quiet"
          icon={<Undo2 className="rtl:-scale-x-100" />}
          disabled={pending !== null}
          loading={pending?.claim === false}
          onClick={() => void onSave({ claim: false }, t("team.released"))}
        >
          {t("team.release")}
        </Button>
      )}
    </div>
  );
}
