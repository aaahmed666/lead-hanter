import { parseFilters, selectLeads } from "@/lib/leads";
import { handle, readObject } from "@/server/http";
import { listLeads } from "@/server/leadsRepo";
import { parseQuickAdd, quickAdd } from "@/server/quickAdd";

export const GET = (request: Request) =>
  handle(request, ({ name }) =>
    selectLeads(listLeads(), parseFilters(new URL(request.url).searchParams), undefined, name),
  );

export const POST = (request: Request) =>
  handle(request, async () => quickAdd(parseQuickAdd(await readObject(request))));
