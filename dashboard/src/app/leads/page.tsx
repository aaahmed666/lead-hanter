import { Suspense } from "react";
import { LeadsSkeleton } from "@/views/leads/LeadsSkeleton";
import { LeadsView } from "@/views/leads/LeadsView";

export default function LeadsPage() {
  return (
    <Suspense fallback={<LeadsSkeleton />}>
      <LeadsView />
    </Suspense>
  );
}
