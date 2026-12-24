import { handle, readObject } from "@/server/http";
import { parsePatch, updateLead } from "@/server/leadsRepo";

export const PATCH = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, async (viewer) =>
    updateLead((await params).id, parsePatch(await readObject(request)), viewer),
  );
