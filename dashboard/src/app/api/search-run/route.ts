import { handle, readObject } from "@/server/http";
import { parseAgent } from "@/server/searchConfig";
import { readSearchRun, startSearchRun } from "@/server/searchRun";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => handle(request, readSearchRun);

export const POST = (request: Request) =>
  handle(request, async () => startSearchRun(parseAgent(await readObject(request))));
