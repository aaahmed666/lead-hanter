import { handle } from "@/server/http";
import { readSearchRun, startSearchRun } from "@/server/searchRun";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => handle(request, readSearchRun);

export const POST = (request: Request) => handle(request, startSearchRun);
