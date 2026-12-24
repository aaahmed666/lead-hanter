"use client";

import { Check, Megaphone, StickyNote, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AssigneeControl } from "@/components/AssigneeControl";
import { StageControl } from "@/components/StageControl";
import { Button, pressedClass } from "@/components/ui/Button";
import { useSaveLead } from "@/components/useSaveLead";
import { stageOf } from "@/lib/leads";
import { isTakenByOther } from "@/lib/team";
import { useViewer } from "@/providers/ViewerProvider";
import { FEEDBACKS, type Feedback, type Lead } from "@/types";
import { NoteForm } from "./NoteForm";

const ICONS: Record<Feedback, ReactNode> = { good: <Check />, ad: <Megaphone />, irrelevant: <X /> };

export function LeadReview({ lead }: { lead: Lead }) {
  const { t } = useTranslation();
  const [editingNote, setEditingNote] = useState(false);
  const { save, pending } = useSaveLead(lead);
  const { name: me } = useViewer();
  const inContact = stageOf(lead) !== null;

  const rate = (feedback: Feedback) => {
    const cleared = lead.feedback === feedback;
    // A rating never moves a student who was already contacted.
    void save({
      feedback: cleared ? null : feedback,
      ...(inContact ? {} : { status: cleared ? "new" : "reviewed" }),
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("leads.rate")} className="flex flex-wrap gap-2">
          {FEEDBACKS.map((feedback) => (
            <Button
              key={feedback}
              icon={ICONS[feedback]}
              className={pressedClass}
              aria-pressed={lead.feedback === feedback}
              disabled={pending !== null}
              loading={pending?.feedback === feedback}
              onClick={() => rate(feedback)}
            >
              {t(`leads.feedback.${feedback}`)}
            </Button>
          ))}
        </div>
        {!editingNote && (
          <Button variant="quiet" icon={<StickyNote />} onClick={() => setEditingNote(true)}>
            {t(lead.note ? "leads.note.edit" : "leads.note.add")}
          </Button>
        )}
      </div>
      <AssigneeControl lead={lead} pending={pending} onSave={save} />
      <StageControl lead={lead} pending={pending} onSave={save} locked={isTakenByOther(lead, me)} />
      {editingNote ? (
        <NoteForm lead={lead} onClose={() => setEditingNote(false)} />
      ) : (
        lead.note && (
          <p dir="auto" className="max-w-prose border-s-2 border-accent ps-3 break-words whitespace-pre-line">
            {lead.note}
          </p>
        )
      )}
    </>
  );
}
