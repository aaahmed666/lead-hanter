"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { errorKey } from "@/lib/api";
import { LIMITS } from "@/lib/constants";
import { useUpdateLead } from "@/services/leads";
import type { Lead } from "@/types";

export function NoteForm({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const { t } = useTranslation();
  const id = useId();
  const [note, setNote] = useState(lead.note ?? "");
  const update = useUpdateLead();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    update.mutate(
      { id: lead.id, patch: { note: note.trim() || null } },
      {
        onSuccess: () => {
          toast(t("leads.note.saved"));
          onClose();
        },
        onError: (error) => toast.error(t(errorKey(error))),
      },
    );
  };

  return (
    <form onSubmit={submit} className="flex max-w-prose flex-col gap-2">
      <label htmlFor={id} className="text-xs text-soft">
        {t("leads.note.label")}
      </label>
      <textarea
        id={id}
        dir="auto"
        rows={2}
        autoFocus
        value={note}
        maxLength={LIMITS.NOTE}
        placeholder={t("leads.note.hint")}
        onChange={(event) => setNote(event.target.value)}
        className="w-full rounded-lg border border-line bg-sheet px-3 py-2 placeholder:text-soft"
      />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" loading={update.isPending}>
          {t("common.save")}
        </Button>
        <Button variant="quiet" disabled={update.isPending} onClick={onClose}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
