const KNOWN_ERRORS = [
  "server_error",
  "config_invalid",
  "config_changed",
  "lead_not_found",
  "list_empty",
  "invalid_phrase",
  "search_running",
  "python_missing",
  "bad_link",
  "text_needed",
  "post_unavailable",
  "add_failed",
  "telegram_token_invalid",
  "telegram_unreachable",
  "telegram_start_missing",
  "telegram_not_ready",
  "telegram_failed",
  "alarm_failed",
  "signed_out",
  "link_ended",
  "too_many_tries",
  "wrong_origin",
  "owner_only",
  "invalid_name",
  "team_full",
  "lead_taken",
  "invalid_task",
  "task_not_found",
  "tasks_full",
  "invalid_price",
  "provider_not_found",
  "provider_taken",
  "handed_over",
  "handoff_invalid",
  "handoff_old",
  "handoff_active",
  "handoff_failed",
  "network",
] as const;

export class RequestError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export const errorKey = (error: unknown) => {
  const code = error instanceof RequestError ? KNOWN_ERRORS.find((known) => known === error.code) : undefined;
  return `errors.${code ?? "unknown"}` as const;
};

export async function api<T>(
  path: string,
  init?: { method: "PATCH" | "PUT" | "POST" | "DELETE"; body: unknown },
): Promise<T> {
  const isFile = init?.body instanceof Blob;
  const response = await fetch(`/api${path}`, {
    method: init?.method,
    headers: init && { "Content-Type": isFile ? "application/zip" : "application/json" },
    body: init && (init.body instanceof Blob ? init.body : JSON.stringify(init.body)),
  }).catch(() => {
    throw new RequestError("network");
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new RequestError((body as { code?: string } | null)?.code ?? "unknown");
  return body as T;
}
