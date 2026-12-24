import { hasToken } from "@/server/guard";
import { deleteRequest, listInbox } from "@/server/store";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const refuse = () => Response.json({ code: "unauthorized" }, { status: 401, headers: NO_STORE });

/** For the owner's dashboard only. */
export async function GET(request: Request) {
  if (!hasToken(request)) return refuse();
  return Response.json({ items: await listInbox() }, { headers: NO_STORE });
}

export async function DELETE(request: Request) {
  if (!hasToken(request)) return refuse();
  const body: unknown = await request.json().catch(() => null);
  const id = (body as { id?: unknown } | null)?.id;
  if (typeof id !== "string") return Response.json({ code: "invalid" }, { status: 422 });
  await deleteRequest(id);
  return Response.json({ code: "deleted" }, { headers: NO_STORE });
}
