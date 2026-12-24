import { ApiError } from "./http";
import { readEnv } from "./automation";
import { addThroughPython, type SiteRequest } from "./python";

/** A free server that fell asleep needs about a minute to answer. */
const TIMEOUT_MS = 90_000;

async function callSite(url: string, token: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  if (!response?.ok) throw new ApiError(502, "site_unreachable");
  return response;
}

const isRequest = (item: unknown): item is Omit<SiteRequest, "source"> => {
  const row = item as Record<string, unknown> | null;
  return ["id", "text", "contact", "created_at"].every((key) => typeof row?.[key] === "string");
};

/**
 * Brings what students sent through the public site. Each request is saved here first and only then deleted
 * there, so a failure repeats a request (Python drops the copy) and never loses one.
 */
export async function pullSiteRequests(): Promise<{ added: number }> {
  const { SITE_URL, SITE_TOKEN } = readEnv();
  if (!SITE_URL || !SITE_TOKEN) return { added: 0 };
  // The token and the students' contacts must not cross the network in the clear.
  if (
    !/^(?:https:\/\/|http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$))/.test(SITE_URL) ||
    !URL.canParse(SITE_URL)
  )
    throw new ApiError(502, "site_unreachable");
  const inbox = new URL("/api/inbox", SITE_URL).href;
  const body: unknown = await (await callSite(inbox, SITE_TOKEN)).json().catch(() => null);
  const items = (body as { items?: unknown } | null)?.items;
  let added = 0;
  for (const item of Array.isArray(items) ? items.filter(isRequest) : []) {
    const { result } = await addThroughPython({ ...item, source: "site" });
    await callSite(inbox, SITE_TOKEN, { method: "DELETE", body: JSON.stringify({ id: item.id }) });
    if (result === "added") added += 1;
  }
  return { added };
}
