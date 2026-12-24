import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { filtersToQuery } from "@/lib/leads";
import { queryKeys } from "@/lib/queryKeys";
import type {
  Lead,
  LeadFilters,
  LeadPatch,
  LeadsPage,
  PipelinePage,
  QuickAdd,
  QuickAddResult,
  Report,
  ReportPeriod,
  TodayPage,
} from "@/types";

const REFRESH_MS = 60_000;

export const useLeads = (filters: LeadFilters) =>
  useQuery({
    queryKey: queryKeys.leadsPage(filters),
    queryFn: () => api<LeadsPage>(`/leads?${filtersToQuery(filters)}`),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  });

export function useUpdateLead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: LeadPatch }) =>
      api<Lead>(`/leads/${encodeURIComponent(id)}`, { method: "PATCH", body: patch }),
    // Ratings also feed the advice on the search page.
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.leads }),
        client.invalidateQueries({ queryKey: queryKeys.searchConfig }),
      ]),
    // Most often someone else took the student a moment ago, so show who.
    onError: () => client.invalidateQueries({ queryKey: queryKeys.leads }),
  });
}

/** Read again every minute, because requests from the public site arrive by themselves. */
export const useToday = () =>
  useQuery({
    queryKey: queryKeys.today,
    queryFn: () => api<TodayPage>("/today"),
    refetchInterval: REFRESH_MS,
  });

export const usePipeline = () =>
  useQuery({
    queryKey: queryKeys.pipeline,
    queryFn: () => api<PipelinePage>("/pipeline"),
    refetchInterval: REFRESH_MS,
  });

export const useReport = (period: ReportPeriod) =>
  useQuery({
    queryKey: queryKeys.report(period),
    queryFn: () => api<Report>(`/report?period=${period}`),
    placeholderData: keepPreviousData,
  });

export function useQuickAdd() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: QuickAdd) => api<QuickAddResult>("/leads", { method: "POST", body }),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.leads }),
  });
}

export function useDeleteContact() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<Lead>(`/leads/${encodeURIComponent(id)}/contact`, { method: "DELETE", body: {} }),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.leads }),
  });
}
