import type { Viewer } from "@/types";
import { audit } from "./audit";
import { ApiError } from "./errors";
import { readSettings } from "./settings";
import { assertSameSite, viewerOf } from "./team";

export { ApiError };

/** The longest list of phrases fits well inside this. */
const MAX_BODY = 512_000;
const REFUSED = [401, 403, 429];
const NO_STORE = { "Cache-Control": "no-store" };

export async function answer(run: () => unknown, headers: () => HeadersInit = () => ({})): Promise<Response> {
  try {
    const body = await run();
    if (body instanceof Response) return body;
    return Response.json(body, { headers: { ...NO_STORE, ...headers() } });
  } catch (error) {
    if (error instanceof ApiError)
      return Response.json({ code: error.code }, { status: error.status, headers: NO_STORE });
    console.error(error);
    return Response.json({ code: "server_error" }, { status: 500, headers: NO_STORE });
  }
}

/** Notes in the security log who was refused. The refusal itself goes on to `answer`. */
export async function watched<T>(request: Request, who: () => string, run: () => T | Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError && REFUSED.includes(error.status)) audit(request, who(), error.code);
    throw error;
  }
}

const isHandoff = (request: Request) => new URL(request.url).pathname === "/api/handoff";

/** For the owner and the members who came with their link. */
export const handle = (request: Request, run: (viewer: Viewer) => unknown): Promise<Response> =>
  answer(() => {
    let who = "unknown";
    return watched(
      request,
      () => who,
      () => {
        assertSameSite(request);
        const viewer = viewerOf(request.headers);
        if (!viewer) throw new ApiError(401, "signed_out");
        who = viewer.name;
        // What is saved here now would be lost when the work comes back.
        if (request.method !== "GET" && readSettings().handed_over_at && !isHandoff(request))
          throw new ApiError(409, "handed_over");
        return run(viewer);
      },
    );
  });

/** Settings, keys and anything that cannot be undone: only at the machine itself. */
export const handleOwner = (request: Request, run: () => unknown): Promise<Response> =>
  handle(request, async ({ owner, name }) => {
    if (!owner) throw new ApiError(403, "owner_only");
    const body = await run();
    if (request.method !== "GET") audit(request, name, "done");
    return body;
  });

export async function readObject(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new ApiError(415, "json_only");
  if (Number(request.headers.get("content-length")) > MAX_BODY) throw new ApiError(413, "too_large");
  const text = await request.text();
  if (text.length > MAX_BODY) throw new ApiError(413, "too_large");
  const body = parse(text);
  if (typeof body !== "object" || body === null || Array.isArray(body))
    throw new ApiError(422, "invalid_body");
  return body as Record<string, unknown>;
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
