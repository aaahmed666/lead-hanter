import type { InboxItem, RequestStore } from "./store";

const TIMEOUT_MS = 15_000;

async function callInbox(method: string, body?: unknown): Promise<Response> {
  const response = await fetch(process.env.INBOX_URL ?? "", {
    method,
    headers: { Authorization: `Bearer ${process.env.SITE_TOKEN}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`inbox answered ${response.status}`);
  return response;
}

/** For a copy of the site without a lasting disk: every request is kept by the copy at INBOX_URL. */
export const remoteStore: RequestStore = {
  // The other copy counts, and refuses when it is full.
  count: async () => 0,
  add: async (item) => {
    await callInbox("POST", item);
  },
  list: async (limit) => {
    const { items } = (await (await callInbox("GET")).json()) as { items: InboxItem[] };
    return items.slice(0, limit);
  },
  remove: async (id) => {
    await callInbox("DELETE", { id });
  },
};
