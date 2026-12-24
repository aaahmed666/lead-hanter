import { selectPipeline } from "@/lib/pipeline";
import { handle } from "@/server/http";
import { listLeads } from "@/server/leadsRepo";

export const GET = (request: Request) => handle(request, () => selectPipeline(listLeads()));
