import { bundleFile } from "@/server/handoff";
import { handleOwner } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => handleOwner(request, bundleFile);
