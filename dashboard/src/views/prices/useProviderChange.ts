import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { errorKey } from "@/lib/api";
import { useProviderAction } from "@/services/prices";
import type { ProviderAction } from "@/types/providers";

/** One change at a time per row, with its error in a toast. */
export function useProviderChange() {
  const { t } = useTranslation();
  const { mutate, isPending, variables } = useProviderAction();
  return {
    change: (action: ProviderAction) =>
      mutate(action, { onError: (error) => toast.error(t(errorKey(error))) }),
    isPending,
    running: isPending ? variables.action : null,
  };
}
