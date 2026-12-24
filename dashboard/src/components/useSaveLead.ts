import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { errorKey } from "@/lib/api";
import { UI_DELAYS } from "@/lib/constants";
import { useUpdateLead } from "@/services/leads";
import type { Lead, LeadPatch } from "@/types";

export type SaveLead = (patch: LeadPatch, message?: string) => Promise<void>;

/** Saves a change to one lead and offers to undo it. `pending` is the change on its way, or null. */
export function useSaveLead(lead: Lead): { save: SaveLead; pending: LeadPatch | null } {
  const { t } = useTranslation();
  const { mutateAsync, isPending, variables } = useUpdateLead();
  const { id, feedback, status } = lead;

  // A change can move the row to another list and unmount it. mutateAsync still settles then; mutate callbacks do not.
  const save = useCallback<SaveLead>(
    async (patch, message) => {
      const send = async (body: LeadPatch, onSaved?: () => void) => {
        try {
          await mutateAsync({ id, patch: body });
          onSaved?.();
        } catch (error) {
          toast.error(t(errorKey(error)));
        }
      };
      const undo: LeadPatch = {
        ...(patch.feedback === undefined ? {} : { feedback }),
        ...(patch.status === undefined ? {} : { status }),
        ...(patch.claim === undefined ? {} : { claim: !patch.claim }),
      };
      await send(patch, () =>
        toast(message ?? t("leads.saved"), {
          duration: UI_DELAYS.UNDO_TOAST,
          action: { label: t("common.undo"), onClick: () => void send(undo) },
        }),
      );
    },
    [feedback, id, mutateAsync, status, t],
  );
  return { save, pending: isPending ? variables.patch : null };
}
