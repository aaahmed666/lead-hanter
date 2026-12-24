import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { TaskBoard } from "@/types";

const REFRESH_MS = 60_000;

/** Refreshed on its own, because two people tick the same list. */
export const useTasks = () =>
  useQuery({
    queryKey: queryKeys.tasks,
    queryFn: () => api<TaskBoard>("/tasks"),
    refetchInterval: REFRESH_MS,
  });

function useTasksChange<Body>(method: "POST" | "PATCH" | "DELETE") {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Body) => api<TaskBoard>("/tasks", { method, body }),
    onSuccess: (board) => client.setQueryData(queryKeys.tasks, board),
  });
}

export const useAddTask = () => useTasksChange<{ title: string }>("POST");
export const useMarkTask = () => useTasksChange<{ id: string; done: boolean }>("PATCH");
export const useRemoveTask = () => useTasksChange<{ id: string }>("DELETE");
