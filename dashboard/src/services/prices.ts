import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { PricesPage, ProviderAction } from "@/types/providers";

const REFRESH_MS = 60_000;

/** Refreshed on its own, because two people ask from the same list. */
export const usePrices = () =>
  useQuery({
    queryKey: queryKeys.prices,
    queryFn: () => api<PricesPage>("/prices"),
    refetchInterval: REFRESH_MS,
  });

export function useProviderAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ProviderAction) => api<PricesPage>("/prices", { method: "PATCH", body }),
    onSuccess: (page) => client.setQueryData(queryKeys.prices, page),
    // Most often the other person asked them a moment ago.
    onError: () => client.invalidateQueries({ queryKey: queryKeys.prices }),
  });
}
