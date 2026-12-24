"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { OWNER } from "@/lib/team";
import type { Viewer } from "@/types";

const ViewerContext = createContext<Viewer>({ name: OWNER, owner: true, team: false });

export const ViewerProvider = ({ viewer, children }: { viewer: Viewer; children: ReactNode }) => (
  <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>
);

export const useViewer = () => useContext(ViewerContext);

/** How a saved name reads to the person looking: "you", the owner, or a member's own name. */
export function usePersonName() {
  const { t } = useTranslation();
  const { name: me } = useViewer();
  return useCallback(
    (name: string) => (name === me ? t("team.you") : name === OWNER ? t("team.owner") : name),
    [me, t],
  );
}
