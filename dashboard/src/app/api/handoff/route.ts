import { giveWork, readHandoff, resumeWork, takeWork } from "@/server/handoff";
import { handleOwner } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => handleOwner(request, readHandoff);

/** Gives the work to another machine. */
export const POST = (request: Request) => handleOwner(request, () => giveWork());

/** Takes the work from another machine's file. */
export const PUT = (request: Request) => handleOwner(request, () => takeWork(request));

/** Goes on here without a file. */
export const DELETE = (request: Request) => handleOwner(request, resumeWork);
