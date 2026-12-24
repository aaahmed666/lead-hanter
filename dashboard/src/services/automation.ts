import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { Automation, TelegramStep } from "@/types";

export const useAutomation = () =>
  useQuery({ queryKey: queryKeys.automation, queryFn: () => api<Automation>("/automation") });

export function useSaveAutomation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Pick<Automation, "auto_search" | "every_hours">) =>
      api<Automation>("/automation", { method: "PUT", body }),
    onSuccess: (saved) => client.setQueryData(queryKeys.automation, saved),
  });
}

export function usePullSiteRequests() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ added: number }>("/site-requests", { method: "POST", body: {} }),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.leads }),
  });
}

export function useTelegramStep() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (step: TelegramStep) =>
      api<{ bot?: string; code?: string }>("/telegram", { method: "POST", body: step }),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.automation }),
  });
}

export const useTryAlarm = () =>
  useMutation({ mutationFn: () => api<{ played: boolean }>("/alarm", { method: "POST", body: {} }) });
