import { buildReport, REPORT_PERIODS } from "@/lib/report";
import { handle } from "@/server/http";
import { listLeads } from "@/server/leadsRepo";

export const GET = (request: Request) =>
  handle(request, () => {
    const asked = new URL(request.url).searchParams.get("period");
    return buildReport(listLeads(), REPORT_PERIODS.find((period) => period === asked) ?? "7");
  });
