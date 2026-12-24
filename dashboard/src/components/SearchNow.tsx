"use client";

import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { errorKey } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { useViewer } from "@/providers/ViewerProvider";
import { useSearchRun, useStartSearch } from "@/services/searchRun";
import type { SearchRun } from "@/types";

function RunState({ run }: { run: SearchRun | undefined }) {
  const { t, i18n } = useTranslation();
  const { owner } = useViewer();
  if (run?.running) return t(owner ? "searchNow.running" : "searchNow.runningRemote");
  if (run?.ok === false) return t("searchNow.failed");
  if (run?.ok)
    return t("searchNow.done", { count: run.added, formatted: formatNumber(run.added, i18n.language) });
  return null;
}

/** Runs the collector from the page. A CAPTCHA, if any, is solved by the user in the window it opens. */
export function SearchNow() {
  const { t } = useTranslation();
  const run = useSearchRun();
  const start = useStartSearch();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="primary"
        icon={<RefreshCw />}
        loading={start.isPending || run.data?.running}
        onClick={() => start.mutate(undefined, { onError: (error) => toast.error(t(errorKey(error))) })}
      >
        {t("searchNow.action")}
      </Button>
      <p role="status" className="max-w-prose text-soft">
        <RunState run={run.data} />
      </p>
    </div>
  );
}
