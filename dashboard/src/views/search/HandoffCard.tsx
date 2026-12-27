"use client";

import { ArrowRightLeft, Download, FileUp, Play } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card, cardClass } from "@/components/ui/Card";
import { ErrorMessage, Skeleton } from "@/components/ui/states";
import { errorKey } from "@/lib/api";
import { HANDOFF_FILE, useHandoff, useMoveWork } from "@/services/handoff";

type Step = Parameters<ReturnType<typeof useMoveWork>["mutate"]>[0];

function TakeFile({ busy, onFile }: { busy: boolean; onFile: (file: File) => void }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="flex items-center gap-2">
        <FileUp className="size-4 shrink-0" aria-hidden />
        {t("handoff.take")}
      </label>
      <input
        id={id}
        type="file"
        accept=".zip,application/zip"
        disabled={busy}
        className="min-h-10 max-w-full text-soft file:me-3 file:min-h-10 file:rounded-lg file:border file:border-solid file:border-line file:bg-sheet file:px-3 file:font-medium file:text-ink"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </div>
  );
}

/** One machine works at a time. This moves the requests and settings to the other one, and back. */
export function HandoffCard() {
  const { t } = useTranslation();
  const handoff = useHandoff();
  const move = useMoveWork();
  const [asked, setAsked] = useState(false);

  if (handoff.isPending) return <Skeleton className="h-40 w-full rounded-xl" />;
  if (handoff.isError)
    return (
      <Card>
        <ErrorMessage
          error={handoff.error}
          onRetry={() => void handoff.refetch()}
          retrying={handoff.isFetching}
        />
      </Card>
    );
  const away = handoff.data.handed_over_at !== null;
  const run = (step: Step) => {
    setAsked(false);
    move.mutate(step, {
      onSuccess: () => toast(t(step === "give" ? "handoff.given" : "handoff.here")),
      onError: (error) => toast.error(t(errorKey(error))),
    });
  };
  const confirm = (step: Step) => (asked ? run(step) : setAsked(true));
  return (
    <section className={`${cardClass} flex flex-col gap-4 p-4 sm:p-6`}>
      <div>
        <h2 className="text-lg font-semibold">{t("handoff.title")}</h2>
        <p role="status" className={`max-w-prose ${away ? "text-warn" : "text-soft"}`}>
          {t(away ? "handoff.away" : "handoff.hint")}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {away ? (
          <>
            <a href={HANDOFF_FILE} download className={buttonClass("primary")}>
              <Download aria-hidden />
              {t("handoff.download")}
            </a>
            <Button icon={<Play />} loading={move.isPending} onClick={() => confirm("resume")}>
              {t(asked ? "handoff.confirmResume" : "handoff.resume")}
            </Button>
          </>
        ) : (
          <Button icon={<ArrowRightLeft />} loading={move.isPending} onClick={() => confirm("give")}>
            {t(asked ? "handoff.confirmGive" : "handoff.give")}
          </Button>
        )}
      </div>
      <TakeFile busy={move.isPending} onFile={run} />
    </section>
  );
}
