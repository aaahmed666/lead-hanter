import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { Handoff } from "@/types/handoff";

/** The file for the other machine, once the work was given. */
export const HANDOFF_FILE = "/api/handoff/file";

export const useHandoff = () =>
  useQuery({ queryKey: queryKeys.handoff, queryFn: () => api<Handoff>("/handoff") });

/** Give the work, go on without a file, or take the work from a file. Everything on screen may change. */
export function useMoveWork() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (step: "give" | "resume" | File) =>
      api<Handoff>("/handoff", {
        method: step === "give" ? "POST" : step === "resume" ? "DELETE" : "PUT",
        body: step instanceof File ? step : {},
      }),
    onSuccess: async (state) => {
      client.setQueryData(queryKeys.handoff, state);
      await client.invalidateQueries();
    },
  });
}
