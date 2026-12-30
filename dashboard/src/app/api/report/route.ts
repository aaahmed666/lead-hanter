import { buildReport, REPORT_PERIODS } from "@/lib/report";
import { handle } from "@/server/http";
import { listLeads } from "@/server/leadsRepo";
import { listStageDates } from "@/server/progressRepo";

export const GET = (request: Request) =>
  handle(request, () => {
    const asked = new URL(request.url).searchParams.get("period");
    const period = REPORT_PERIODS.find((one) => one === asked) ?? "7";
    return buildReport(listLeads(), period, Date.now(), listStageDates());
  });
