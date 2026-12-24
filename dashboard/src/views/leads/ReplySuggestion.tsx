"use client";

import { Copy, RefreshCw, Send } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button, buttonClass } from "@/components/ui/Button";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup";
import { LIMITS } from "@/lib/constants";
import { draftsFor, REPLY_KINDS, replyTarget, type ReplyKind } from "@/lib/replies";
import type { Lead } from "@/types";

/** A draft to edit and copy. Nothing here sends: the user presses send on the platform. */
export function ReplySuggestion({ lead }: { lead: Lead }) {
  const { t } = useTranslation();
  const id = useId();
  const [kind, setKind] = useState<ReplyKind>("comment");
  const [index, setIndex] = useState(0);
  const [text, setText] = useState(() => draftsFor(lead, "comment")[0] ?? "");
  const kinds = useMemo(() => REPLY_KINDS.map((value) => ({ value, label: t(`leads.reply.${value}`) })), [t]);
  const target = replyTarget(lead, kind, text.trim());

  const show = (nextKind: ReplyKind, nextIndex: number) => {
    const drafts = draftsFor(lead, nextKind);
    setKind(nextKind);
    setIndex(nextIndex % drafts.length);
    setText(drafts[nextIndex % drafts.length] ?? "");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text.trim());
      toast(t("leads.reply.copied"));
    } catch {
      toast.error(t("leads.reply.copyFailed"));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <h2 id={`${id}-title`} className="font-semibold">
        {t("leads.reply.title")}
      </h2>
      <ChoiceGroup
        label={t("leads.reply.kind")}
        value={kind}
        options={kinds}
        onChange={(next) => show(next, 0)}
      />
      <textarea
        aria-labelledby={`${id}-title`}
        dir="auto"
        rows={6}
        value={text}
        maxLength={LIMITS.NOTE}
        onChange={(event) => setText(event.target.value)}
        className="w-full rounded-lg border border-line bg-sheet p-3 leading-loose"
      />
      <div className="flex flex-wrap gap-2">
        {target && (
          <a
            href={target}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void copy()}
            className={buttonClass("primary")}
          >
            <Send aria-hidden className="rtl:-scale-x-100" />
            {t(kind === "comment" ? "leads.reply.openComment" : "leads.reply.openMessage")}
          </a>
        )}
        <Button icon={<Copy />} onClick={copy}>
          {t("leads.reply.copy")}
        </Button>
        <Button variant="quiet" icon={<RefreshCw />} onClick={() => show(kind, index + 1)}>
          {t("leads.reply.another")}
        </Button>
      </div>
      <p className="text-xs text-soft">{t("leads.reply.hint")}</p>
    </div>
  );
}
