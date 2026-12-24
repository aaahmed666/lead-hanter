import { checkForm, readForm } from "@/lib/requestForm";
import { isAllowed, isSameOrigin } from "@/server/guard";
import { saveRequest } from "@/server/store";

const MAX_BODY = 20_000;
const answer = (code: string, status: number) => Response.json({ code }, { status });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return answer("forbidden", 403);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return answer("invalid", 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return answer("invalid", 422);
  }
  // People never see this field. A program that fills it gets the usual answer and nothing is saved.
  if ((body as { website?: unknown } | null)?.website) return answer("saved", 201);
  const form = readForm(body);
  if (!form || Object.keys(checkForm(form)).length) return answer("invalid", 422);
  if (!isAllowed(request)) return answer("too_many", 429);
  try {
    return (await saveRequest(form)) ? answer("saved", 201) : answer("unavailable", 503);
  } catch (error) {
    console.error("request not saved:", error instanceof Error ? error.message : "unknown");
    return answer("unavailable", 503);
  }
}
