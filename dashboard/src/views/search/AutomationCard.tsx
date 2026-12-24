"use client";

import { BellRing, Download } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Card, cardClass } from "@/components/ui/Card";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup";
import { ErrorMessage, Skeleton } from "@/components/ui/states";
import { errorKey } from "@/lib/api";
import { SEARCH_EVERY_HOURS } from "@/lib/constants";
import { formatNumber } from "@/lib/format";
import { useAutomation, usePullSiteRequests, useSaveAutomation, useTryAlarm } from "@/services/automation";
import type { Automation } from "@/types";
import { TelegramSetup } from "./TelegramSetup";

const SERVICES = [
  { name: "telegram", ready: "telegram_ready", keys: "" },
  { name: "youtube", ready: "youtube_ready", keys: "YOUTUBE_API_KEY" },
  { name: "site", ready: "site_ready", keys: "SITE_URL, SITE_TOKEN" },
] as const;
const SWITCH = ["on", "off"] as const;

function ConnectedServices({ automation }: { automation: Automation }) {
  const { t, i18n } = useTranslation();
  const pull = usePullSiteRequests();
  const onPull = () =>
    pull.mutate(undefined, {
      onSuccess: ({ added }) =>
        toast(t("automation.pulled", { count: added, formatted: formatNumber(added, i18n.language) })),
      onError: (error) => toast.error(t(errorKey(error))),
    });
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs text-soft">{t("automation.services")}</h3>
      <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-[auto_1fr]">
        {SERVICES.map(({ name, ready, keys }) => (
          <div key={name} className="contents">
            <dt className="font-medium">{t(`automation.${name}`)}</dt>
            <dd className={automation[ready] ? "text-good" : "break-words text-soft"}>
              {t(
                automation[ready]
                  ? "automation.ready"
                  : name === "telegram"
                    ? "automation.notLinked"
                    : "automation.missing",
                { keys },
              )}
            </dd>
          </div>
        ))}
      </dl>
      <TelegramSetup ready={automation.telegram_ready} />
      {automation.site_ready && (
        <Button icon={<Download />} loading={pull.isPending} onClick={onPull} className="self-start">
          {t("automation.pull")}
        </Button>
      )}
    </div>
  );
}

export function AutomationCard() {
  const { t, i18n } = useTranslation();
  const automation = useAutomation();
  const save = useSaveAutomation();
  const alarm = useTryAlarm();
  const switches = useMemo(() => SWITCH.map((value) => ({ value, label: t(`automation.${value}`) })), [t]);
  const intervals = useMemo(
    () =>
      SEARCH_EVERY_HOURS.map((hours) => ({
        value: String(hours),
        label: t("automation.hours", { count: hours, formatted: formatNumber(hours, i18n.language) }),
      })),
    [i18n.language, t],
  );

  if (automation.isPending) return <Skeleton className="h-64 w-full rounded-xl" />;
  if (automation.isError)
    return (
      <Card>
        <ErrorMessage
          error={automation.error}
          onRetry={() => void automation.refetch()}
          retrying={automation.isFetching}
        />
      </Card>
    );
  const { auto_search, every_hours } = automation.data;
  const change = (next: Partial<Automation>) =>
    save.mutate(
      { auto_search, every_hours, ...next },
      {
        onSuccess: () => toast(t("automation.saved")),
        onError: (error) => toast.error(t(errorKey(error))),
      },
    );
  return (
    <section className={`${cardClass} flex flex-col gap-5 p-4 sm:p-6`}>
      <div>
        <h2 className="text-lg font-semibold">{t("automation.title")}</h2>
        <p className="max-w-prose text-soft">{t("automation.hint")}</p>
      </div>
      <fieldset disabled={save.isPending} className="flex flex-wrap gap-x-8 gap-y-4 disabled:opacity-60">
        <legend className="sr-only">{t("automation.title")}</legend>
        <ChoiceGroup
          label={t("automation.state")}
          value={auto_search ? "on" : "off"}
          options={switches}
          onChange={(value) => change({ auto_search: value === "on" })}
        />
        {auto_search && (
          <ChoiceGroup
            label={t("automation.every")}
            value={String(every_hours)}
            options={intervals}
            onChange={(value) => change({ every_hours: Number(value) })}
          />
        )}
      </fieldset>
      <div className="flex flex-col gap-2">
        <p className="max-w-prose text-soft">{t("automation.alarmHint")}</p>
        <Button
          icon={<BellRing />}
          className="self-start"
          loading={alarm.isPending}
          onClick={() => alarm.mutate(undefined, { onError: (error) => toast.error(t(errorKey(error))) })}
        >
          {t("automation.tryAlarm")}
        </Button>
      </div>
      <ConnectedServices automation={automation.data} />
    </section>
  );
}
