import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { SearchRun } from "@/types";

const POLL_MS = 3000;

/** The running search, watched until it ends. New leads then load by themselves. */
export function useSearchRun() {
  const client = useQueryClient();
  const run = useQuery({
    queryKey: queryKeys.searchRun,
    queryFn: () => api<SearchRun>("/search-run"),
    refetchInterval: (query) => (query.state.data?.running ? POLL_MS : false),
  });
  const wasRunning = useRef(false);
  const running = run.data?.running ?? false;
  useEffect(() => {
    if (wasRunning.current && !running) {
      void client.invalidateQueries({ queryKey: queryKeys.leads });
      void client.invalidateQueries({ queryKey: queryKeys.searchConfig });
    }
    wasRunning.current = running;
  }, [client, running]);
  return run;
}

export function useStartSearch() {
  const client = useQueryClient();
  return useMutation({
    /** Every platform, or only the one named. */
    mutationFn: (agent?: string) =>
      api<SearchRun>("/search-run", { method: "POST", body: agent ? { agent } : {} }),
    onSuccess: (run) => client.setQueryData(queryKeys.searchRun, run),
    onError: () => void client.invalidateQueries({ queryKey: queryKeys.searchRun }),
  });
}
