import { handle } from "@/server/http";
import { deleteContact } from "@/server/leadsRepo";

export const DELETE = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, async () => deleteContact((await params).id));
