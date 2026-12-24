import { handleOwner } from "@/server/http";
import { deleteContact } from "@/server/leadsRepo";

export const DELETE = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handleOwner(request, async () => deleteContact((await params).id));
