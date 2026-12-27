import type { LeadFilters, ReportPeriod } from "@/types";

export const queryKeys = {
  leads: ["leads"] as const,
  leadsPage: (filters: LeadFilters) => ["leads", filters] as const,
  // Under "leads", so a change to any lead refreshes these too.
  today: ["leads", "today"] as const,
  pipeline: ["leads", "pipeline"] as const,
  report: (period: ReportPeriod) => ["leads", "report", period] as const,
  prices: ["prices"] as const,
  tasks: ["tasks"] as const,
  team: ["team"] as const,
  handoff: ["handoff"] as const,
  automation: ["automation"] as const,
  searchConfig: ["search-config"] as const,
  searchRun: ["search-run"] as const,
};
