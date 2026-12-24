"use client";

import { Plus } from "lucide-react";
import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { cardClass } from "@/components/ui/Card";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup";
import { errorKey } from "@/lib/api";
import { LIMITS } from "@/lib/constants";
import { useQuickAdd } from "@/services/leads";

/** Only asked when there is no link: a link names its platform. */
const PLACES = ["telegram", "whatsapp", "x", "snapchat", "discord", "other"] as const;
const FIELD = "w-full rounded-lg border border-line bg-sheet p-3 aria-invalid:border-warn";

export function QuickAddForm() {
  const { t } = useTranslation();
  const id = useId();
  const textField = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [platform, setPlatform] = useState<(typeof PLACES)[number]>("telegram");
  const [error, setError] = useState<string | null>(null);
  const add = useQuickAdd();
  const places = useMemo(() => PLACES.map((value) => ({ value, label: t(`platform.${value}`) })), [t]);

  const fail = (message: string) => {
    setError(message);
    textField.current?.focus();
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (add.isPending) return;
    if (!text.trim() && !url.trim()) return fail(t("quickAdd.required"));
    setError(null);
    try {
      const { result, lead } = await add.mutateAsync({ text, url, platform: url.trim() ? "" : platform });
      setText("");
      setUrl("");
      toast(
        result === "exists"
          ? t("quickAdd.exists")
          : t("quickAdd.added", { service: t(`service.${lead.service ?? "project"}`), score: lead.score }),
      );
    } catch (reason) {
      fail(t(errorKey(reason)));
    }
  };

  return (
    <details className={`${cardClass} p-4 sm:p-6`}>
      <summary className="cursor-pointer font-semibold">{t("quickAdd.title")}</summary>
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <p className="max-w-prose text-soft">{t("quickAdd.hint")}</p>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-text`}>{t("quickAdd.text")}</label>
          <textarea
            ref={textField}
            id={`${id}-text`}
            dir="auto"
            rows={4}
            value={text}
            maxLength={LIMITS.POST}
            aria-invalid={error !== null}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => setText(event.target.value)}
            className={`${FIELD} leading-loose`}
          />
          {error && (
            <p id={`${id}-error`} role="alert" className="text-warn">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-url`}>{t("quickAdd.url")}</label>
          <input
            id={`${id}-url`}
            type="url"
            dir="ltr"
            value={url}
            maxLength={LIMITS.URL}
            onChange={(event) => setUrl(event.target.value)}
            className={FIELD}
          />
        </div>
        {!url.trim() && (
          <ChoiceGroup
            label={t("quickAdd.platform")}
            value={platform}
            options={places}
            onChange={setPlatform}
          />
        )}
        <Button
          type="submit"
          variant="primary"
          icon={<Plus />}
          loading={add.isPending}
          className="self-start"
        >
          {t("quickAdd.action")}
        </Button>
      </form>
    </details>
  );
}
