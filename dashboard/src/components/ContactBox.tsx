"use client";

import { Copy, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { errorKey } from "@/lib/api";
import { useViewer } from "@/providers/ViewerProvider";
import { useDeleteContact } from "@/services/leads";
import type { Lead } from "@/types";

/** What the student left in the public form. Deleting it cannot be undone, so it takes a second press. */
export function ContactBox({ lead, contact }: { lead: Lead; contact: string }) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const remove = useDeleteContact();
  const { owner } = useViewer();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(contact);
      toast(t("leads.contact.copied"));
    } catch {
      toast.error(t("leads.reply.copyFailed"));
    }
  };
  const press = async () => {
    if (!confirming) return setConfirming(true);
    try {
      await remove.mutateAsync(lead.id);
      toast(t("leads.contact.deleted"));
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-good-soft px-3 py-2">
      <span className="text-good">{t("leads.contact.label")}</span>
      <bdi className="me-auto font-semibold break-all">{contact}</bdi>
      <Button icon={<Copy />} onClick={copy}>
        {t("common.copy")}
      </Button>
      {owner && (
        <Button icon={<Trash2 />} loading={remove.isPending} onClick={press}>
          {t(confirming ? "common.confirmDelete" : "common.delete")}
        </Button>
      )}
    </div>
  );
}
