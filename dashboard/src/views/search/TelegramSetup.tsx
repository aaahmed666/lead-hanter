"use client";

import { ClipboardList, HandCoins, Send } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button, buttonClass } from "@/components/ui/Button";
import { errorKey } from "@/lib/api";
import { useTelegramStep } from "@/services/automation";

const BOT_FATHER = "https://t.me/BotFather";

const SEND_ICONS = { test: <Send />, summary: <ClipboardList />, asks: <HandCoins /> };

function SendNow({ step }: { step: "test" | "summary" | "asks" }) {
  const { t } = useTranslation();
  const send = useTelegramStep();
  return (
    <Button
      icon={SEND_ICONS[step]}
      loading={send.isPending}
      onClick={() =>
        send.mutate(
          { step },
          {
            onSuccess: () => toast(t(`telegram.${step}Sent`)),
            onError: (error) => toast.error(t(errorKey(error))),
          },
        )
      }
    >
      {t(`telegram.${step}`)}
    </Button>
  );
}

/** Links the user's own bot: paste its token, press Start in Telegram, then confirm. */
export function TelegramSetup({ ready }: { ready: boolean }) {
  const { t } = useTranslation();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState("");
  const [link, setLink] = useState<{ bot: string; code: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const step = useTelegramStep();

  const submitToken = async (event: FormEvent) => {
    event.preventDefault();
    if (step.isPending) return;
    setError(null);
    try {
      const { bot, code } = await step.mutateAsync({ step: "token", token });
      if (bot && code) setLink({ bot, code });
      setToken("");
    } catch (reason) {
      setError(t(errorKey(reason)));
      field.current?.focus();
    }
  };
  const confirm = async () => {
    if (!link) return;
    setError(null);
    try {
      await step.mutateAsync({ step: "start", code: link.code });
      setLink(null);
      toast(t("telegram.linked"));
    } catch (reason) {
      setError(t(errorKey(reason)));
    }
  };

  if (ready && !link)
    return (
      <div className="flex flex-wrap gap-2">
        <SendNow step="summary" />
        <SendNow step="asks" />
        <SendNow step="test" />
      </div>
    );
  const message = error && (
    <p id={`${id}-error`} role="alert" className="text-warn">
      {error}
    </p>
  );
  return (
    <div className="flex max-w-prose flex-col gap-4 rounded-lg bg-muted p-4">
      <h3 className="font-semibold">{t("telegram.title")}</h3>
      {link ? (
        <>
          <p>{t("telegram.startHint")}</p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://t.me/${link.bot}?start=${link.code}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass("primary")}
            >
              {t("telegram.openBot")}
            </a>
            <Button loading={step.isPending} onClick={() => void confirm()}>
              {t("telegram.confirm")}
            </Button>
          </div>
          {message}
        </>
      ) : (
        <form onSubmit={submitToken} noValidate className="flex flex-col gap-3">
          <p>
            {t("telegram.tokenHint")}{" "}
            <a href={BOT_FATHER} target="_blank" rel="noopener noreferrer" className="text-accent underline">
              @BotFather
            </a>
          </p>
          <label htmlFor={`${id}-token`}>{t("telegram.token")}</label>
          <input
            ref={field}
            id={`${id}-token`}
            type="password"
            dir="ltr"
            autoComplete="off"
            maxLength={100}
            value={token}
            aria-invalid={error !== null}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => setToken(event.target.value)}
            className="min-h-10 w-full rounded-lg border border-line bg-sheet px-3 aria-invalid:border-warn"
          />
          {message}
          <Button type="submit" variant="primary" loading={step.isPending} className="self-start">
            {t("telegram.saveToken")}
          </Button>
        </form>
      )}
    </div>
  );
}
