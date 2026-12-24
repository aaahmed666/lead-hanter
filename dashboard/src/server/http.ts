export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;

/** The app has no sign-in, so it answers this machine only: no other host name, no other site's page. */
function assertLocal(request: Request) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  if (!LOCAL_HOST.test(host) || (origin && origin !== `http://${host}`)) throw new ApiError(403, "not_local");
}

export async function handle(request: Request, run: () => unknown): Promise<Response> {
  try {
    assertLocal(request);
    return Response.json(await run(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ApiError) return Response.json({ code: error.code }, { status: error.status });
    console.error(error);
    return Response.json({ code: "server_error" }, { status: 500 });
  }
}

export async function readObject(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new ApiError(415, "json_only");
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || Array.isArray(body))
    throw new ApiError(422, "invalid_body");
  return body as Record<string, unknown>;
}
