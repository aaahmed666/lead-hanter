import { handleOwner } from "@/server/http";
import { pullSiteRequests } from "@/server/siteRequests";

export const POST = (request: Request) => handleOwner(request, pullSiteRequests);
