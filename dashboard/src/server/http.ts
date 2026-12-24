import type { Viewer } from "@/types";
import { ApiError } from "./errors";
import { assertSameSite, viewerOf } from "./team";

export { ApiError };

const NO_STORE = { "Cache-Control": "no-store" };

export async function answer(run: () => unknown, headers: () => HeadersInit = () => ({})): Promise<Response> {
  try {
    const body = await run();
    return Response.json(body, { headers: { ...NO_STORE, ...headers() } });
  } catch (error) {
    if (error instanceof ApiError)
      return Response.json({ code: error.code }, { status: error.status, headers: NO_STORE });
    console.error(error);
    return Response.json({ code: "server_error" }, { status: 500, headers: NO_STORE });
  }
}

/** For the owner and the members who came with their link. */
export const handle = (request: Request, run: (viewer: Viewer) => unknown): Promise<Response> =>
  answer(() => {
    assertSameSite(request);
    const viewer = viewerOf(request.headers);
    if (!viewer) throw new ApiError(401, "signed_out");
    return run(viewer);
  });

/** Settings, keys and anything that cannot be undone: only at the machine itself. */
export const handleOwner = (request: Request, run: () => unknown): Promise<Response> =>
  handle(request, ({ owner }) => {
    if (!owner) throw new ApiError(403, "owner_only");
    return run();
  });

export async function readObject(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new ApiError(415, "json_only");
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || Array.isArray(body))
    throw new ApiError(422, "invalid_body");
  return body as Record<string, unknown>;
}
