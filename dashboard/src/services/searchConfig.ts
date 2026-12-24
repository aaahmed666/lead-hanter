import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { buildMatcher } from "@/lib/arabic";
import { api, RequestError } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { PhraseList, SearchConfig } from "@/types";

export const useSearchConfig = () =>
  useQuery({ queryKey: queryKeys.searchConfig, queryFn: () => api<SearchConfig>("/search-config") });

/** Marks in a post the words that made the tool keep it. */
export function useMatcher() {
  const { data } = useSearchConfig();
  return useMemo(
    () => buildMatcher(data ? [...data.keywords, ...data.club_keywords, ...data.signals] : []),
    [data],
  );
}

export function useSavePhrases() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ list, phrases }: { list: PhraseList; phrases: string[] }) => {
      const version = client.getQueryData<SearchConfig>(queryKeys.searchConfig)?.version;
      return api<SearchConfig>("/search-config", { method: "PUT", body: { version, list, phrases } });
    },
    // The answer is the whole new config, so there is nothing to fetch again.
    onSuccess: (config) => client.setQueryData(queryKeys.searchConfig, config),
    onError: (error) => {
      if (error instanceof RequestError && error.code === "config_changed")
        void client.invalidateQueries({ queryKey: queryKeys.searchConfig });
    },
  });
}
