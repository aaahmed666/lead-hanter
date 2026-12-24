import { LIMITS } from "@/lib/constants";
import type { QuickAdd, QuickAddResult } from "@/types";
import { ApiError } from "./http";
import { getLead } from "./leadsRepo";
import { addThroughPython } from "./python";

export function parseQuickAdd({ url = "", text = "", platform = "" }: Record<string, unknown>): QuickAdd {
  if (
    typeof url !== "string" ||
    typeof text !== "string" ||
    typeof platform !== "string" ||
    url.length > LIMITS.URL ||
    text.length > LIMITS.POST ||
    !/^[a-z_]{0,20}$/.test(platform)
  )
    throw new ApiError(422, "invalid_body");
  if (!url.trim() && !text.trim()) throw new ApiError(422, "text_needed");
  return { url: url.trim(), text: text.trim(), platform };
}

export async function quickAdd(request: QuickAdd): Promise<QuickAddResult> {
  const { result, id } = await addThroughPython(request);
  return { result, lead: getLead(id) };
}
