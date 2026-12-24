import { hasToken } from "@/server/guard";
import { deleteRequest, keepItem, listInbox, readItem } from "@/server/store";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const refuse = () => Response.json({ code: "unauthorized" }, { status: 401, headers: NO_STORE });

/** For the owner's dashboard only. */
export async function GET(request: Request) {
  if (!hasToken(request)) return refuse();
  return Response.json({ items: await listInbox() }, { headers: NO_STORE });
}

/** Another copy of the site hands over a request it has already checked. */
export async function POST(request: Request) {
  if (!hasToken(request)) return refuse();
  const item = readItem(await request.json().catch(() => null));
  if (!item) return Response.json({ code: "invalid" }, { status: 422 });
  const kept = await keepItem(item);
  return Response.json({ code: kept ? "saved" : "unavailable" }, { status: kept ? 201 : 503 });
}

export async function DELETE(request: Request) {
  if (!hasToken(request)) return refuse();
  const body: unknown = await request.json().catch(() => null);
  const id = (body as { id?: unknown } | null)?.id;
  if (typeof id !== "string") return Response.json({ code: "invalid" }, { status: 422 });
  await deleteRequest(id);
  return Response.json({ code: "deleted" }, { headers: NO_STORE });
}
