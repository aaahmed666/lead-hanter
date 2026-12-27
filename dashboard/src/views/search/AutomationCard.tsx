"use client";

import { BellRing } from "lucide-react";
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
import { useAutomation, useSaveAutomation, useTryAlarm } from "@/services/automation";
import type { Automation } from "@/types";
import { TelegramSetup } from "./TelegramSetup";

const SERVICES = [
  { name: "telegram", ready: "telegram_ready", keys: "" },
  { name: "youtube", ready: "youtube_ready", keys: "YOUTUBE_API_KEY" },
] as const;
const SWITCH = ["on", "off"] as const;

function ConnectedServices({ automation }: { automation: Automation }) {
  const { t } = useTranslation();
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
        <dt className="font-medium">{t("automation.reader")}</dt>
        <dd className={automation.telegram_reader === "running" ? "text-good" : "text-soft"}>
          {t(`automation.readerState.${automation.telegram_reader}`)}
        </dd>
        {automation.telegram_ready && (
          <>
            <dt className="font-medium">{t("automation.bot")}</dt>
            <dd className={automation.telegram_bot === "running" ? "text-good" : "text-soft"}>
              {t(`automation.botState.${automation.telegram_bot}`)}
            </dd>
          </>
        )}
      </dl>
      <TelegramSetup ready={automation.telegram_ready} />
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
        label:
          hours === 0
            ? t("automation.nonstop")
            : t("automation.hours", { count: hours, formatted: formatNumber(hours, i18n.language) }),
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
