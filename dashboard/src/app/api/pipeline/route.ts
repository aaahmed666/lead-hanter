import { selectPipeline } from "@/lib/pipeline";
import { handle } from "@/server/http";
import { listLeads } from "@/server/leadsRepo";
import { listTalks } from "@/server/progressRepo";

export const GET = (request: Request) =>
  handle(request, () => selectPipeline(listLeads(), Date.now(), listTalks()));
