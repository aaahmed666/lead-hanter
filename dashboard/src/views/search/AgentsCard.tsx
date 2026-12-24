"use client";

import { Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PlatformIcon } from "@/components/PlatformIcon";
import { Button } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { errorKey } from "@/lib/api";
import { formatAgo, formatNumber } from "@/lib/format";
import { useSearchRun, useStartSearch } from "@/services/searchRun";
import type { SearchAgent } from "@/types";

/** Every platform is searched by its own agent, and each can be run without waiting for the others. */
export function AgentsCard({ agents }: { agents: SearchAgent[] }) {
  const { t, i18n } = useTranslation();
  const run = useSearchRun();
  const start = useStartSearch();
  if (!agents.length) return null;
  const count = (key: string, value: number) =>
    t(`search.agents.${key}`, { count: value, formatted: formatNumber(value, i18n.language) });
  return (
    <section className={`${cardClass} py-4 sm:py-6`}>
      <div className="px-4 sm:px-6">
        <h2 className="text-lg font-semibold">{t("search.agents.title")}</h2>
        <p className="max-w-prose text-soft">{t("search.agents.hint")}</p>
      </div>
      <ul className="mt-4 divide-y divide-line border-t border-line">
        {agents.map((agent) => {
          const name = t(`platform.${agent.platform}`);
          return (
            <li key={agent.platform} className="flex items-start gap-3 px-4 py-4 sm:px-6">
              <span className="pt-1">
                <PlatformIcon platform={agent.platform} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h3 className="font-medium">{name}</h3>
                <p className="max-w-prose">{t(`search.agents.about.${agent.platform}`)}</p>
                <p className="flex flex-wrap gap-x-4 text-soft">
                  <span>{count("requests", agent.requests)}</span>
                  {agent.phrases > 0 && (
                    <>
                      <span>{count("phrases", agent.phrases)}</span>
                      <span>{count("every", agent.every_hours)}</span>
                    </>
                  )}
                  {agent.last_run_at && (
                    <span>
                      {t("search.agents.last", { ago: formatAgo(agent.last_run_at, i18n.language) })}
                    </span>
                  )}
                </p>
              </div>
              {agent.phrases > 0 && (
                <Button
                  icon={<Play />}
                  aria-label={t("search.agents.runOne", { platform: name })}
                  loading={start.isPending && start.variables === agent.platform}
                  disabled={start.isPending || run.data?.running}
                  onClick={() =>
                    start.mutate(agent.platform, { onError: (error) => toast.error(t(errorKey(error))) })
                  }
                >
                  {t("search.agents.run")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
