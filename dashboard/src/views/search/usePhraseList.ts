import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { errorKey } from "@/lib/api";
import { UI_DELAYS } from "@/lib/constants";
import { useSavePhrases } from "@/services/searchConfig";
import type { PhraseList } from "@/types";

/** Add, replace and remove for one list. Each action is one save of that list, and removal can be undone. */
export function usePhraseList(list: PhraseList, phrases: string[]) {
  const { t } = useTranslation();
  const { mutate, isPending, variables } = useSavePhrases();
  const onError = useCallback((error: unknown) => void toast.error(t(errorKey(error))), [t]);

  const add = useCallback(
    (phrase: string, done: () => void) =>
      mutate(
        { list, phrases: [...phrases, phrase] },
        {
          onSuccess: () => {
            toast(t("search.saved"));
            done();
          },
          onError,
        },
      ),
    [list, mutate, onError, phrases, t],
  );
  const replace = useCallback(
    (old: string, phrase: string, done: () => void) =>
      mutate(
        { list, phrases: phrases.map((item) => (item === old ? phrase : item)) },
        {
          onSuccess: () => {
            toast(t("search.saved"));
            done();
          },
          onError,
        },
      ),
    [list, mutate, onError, phrases, t],
  );
  const remove = useCallback(
    (phrase: string) =>
      mutate(
        { list, phrases: phrases.filter((item) => item !== phrase) },
        {
          onSuccess: () =>
            toast(t("search.removed"), {
              duration: UI_DELAYS.UNDO_TOAST,
              action: { label: t("common.undo"), onClick: () => mutate({ list, phrases }, { onError }) },
            }),
          onError,
        },
      ),
    [list, mutate, onError, phrases, t],
  );
  const isRemoving = (phrase: string) =>
    isPending && variables.phrases.length < phrases.length && !variables.phrases.includes(phrase);
  return { add, replace, remove, isPending, isRemoving };
}
