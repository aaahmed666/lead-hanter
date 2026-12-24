import { handle } from "@/server/http";
import { pullSiteRequests } from "@/server/siteRequests";

export const POST = (request: Request) => handle(request, pullSiteRequests);
