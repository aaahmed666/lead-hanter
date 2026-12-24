import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { Team } from "@/types";

export const useTeam = () => useQuery({ queryKey: queryKeys.team, queryFn: () => api<Team>("/team") });

function useTeamChange(method: "POST" | "DELETE") {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api<Team>("/team", { method, body: { name } }),
    onSuccess: (team) => client.setQueryData(queryKeys.team, team),
  });
}

export const useSaveMember = () => useTeamChange("POST");
export const useRemoveMember = () => useTeamChange("DELETE");

export const useJoin = () =>
  useMutation({ mutationFn: (key: string) => api("/session", { method: "POST", body: { key } }) });
