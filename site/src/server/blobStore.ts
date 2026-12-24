import { getStore } from "@netlify/blobs";
import type { InboxItem, RequestStore } from "./store";

/** Strong, so a request the dashboard has just deleted is not handed over again. */
const requests = () => getStore({ name: "requests", consistency: "strong" });
const keys = async () => (await requests().list()).blobs.map(({ key }) => key).sort();

/** Netlify keeps no disk between two visits, so each request is one blob in its private store. */
export const blobStore: RequestStore = {
  count: async () => (await keys()).length,
  add: async (item) => {
    await requests().setJSON(item.id, item);
  },
  // An id starts with its time, so the sorted keys are oldest first.
  list: async (limit) => {
    const oldest = (await keys()).slice(0, limit);
    const items = await Promise.all(
      oldest.map((key) => requests().get(key, { type: "json" }) as Promise<InboxItem | null>),
    );
    return items.filter((item) => item !== null);
  },
  remove: async (id) => {
    await requests().delete(id);
  },
};
