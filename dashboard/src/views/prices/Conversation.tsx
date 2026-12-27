"use client";

import { useTranslation } from "react-i18next";
import { formatDate } from "@/lib/format";
import { usePersonName } from "@/providers/ViewerProvider";
import type { ProviderMessage } from "@/types/providers";

/** What we wrote and what they answered, the oldest first. */
export function Conversation({ messages }: { messages: ProviderMessage[] }) {
  const { t, i18n } = useTranslation();
  const personName = usePersonName();
  if (!messages.length) return null;
  return (
    <ol aria-label={t("prices.conversation")} className="flex flex-col gap-3">
      {messages.map(({ at, side, by, text }) => (
        <li
          key={`${at}-${side}`}
          className={`flex max-w-prose flex-col gap-1 ${side === "us" ? "self-start" : "self-end"}`}
        >
          <p className="text-soft">
            <bdi className="font-semibold">
              {side === "them" ? t("prices.provider") : by ? personName(by) : t("prices.us")}
            </bdi>
            <time dateTime={at} className="ms-3">
              {formatDate(at, i18n.language)}
            </time>
          </p>
          <p
            dir="auto"
            className={`rounded-lg p-3 break-words whitespace-pre-line ${side === "us" ? "bg-muted" : "border border-line"}`}
          >
            {text}
          </p>
        </li>
      ))}
    </ol>
  );
}
