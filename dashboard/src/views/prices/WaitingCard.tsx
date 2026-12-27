"use client";

import { BellRing, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { formatAgo } from "@/lib/format";
import { REMINDER } from "@/lib/pricing";
import type { Provider } from "@/types/providers";
import { MessageBox } from "./MessageBox";
import { ProviderPost } from "./ProviderPost";
import { QuoteForm } from "./QuoteForm";
import { useProviderChange } from "./useProviderChange";

/** Written to, with no price yet. `due` adds the one reminder. */
export function WaitingCard({ provider, due }: { provider: Provider; due: boolean }) {
  const { t, i18n } = useTranslation();
  const { change, isPending, running } = useProviderChange();
  const { id, task, asked_at } = provider;
  return (
    <li className="flex flex-col gap-4 border-t border-line p-4 first:border-t-0 sm:p-6">
      <ProviderPost provider={provider} />
      <p className="text-soft">
        {task && t(`prices.task.${task}`)}
        {asked_at && <span className="ms-3">{formatAgo(asked_at, i18n.language)}</span>}
      </p>
      {due && <MessageBox text={REMINDER} url={provider.url} />}
      <QuoteForm
        // An answer that arrives from Telegram fills the form again.
        key={provider.note}
        answer={provider.note ?? ""}
        saving={running === "quoted"}
        onSave={(quote) => change({ id, action: "quoted", ...quote })}
      />
      <div className="flex flex-wrap gap-2">
        {due && (
          <Button
            icon={<BellRing />}
            disabled={isPending}
            loading={running === "reminded"}
            onClick={() => change({ id, action: "reminded" })}
          >
            {t("prices.reminded")}
          </Button>
        )}
        <Button
          variant="quiet"
          icon={<X />}
          disabled={isPending}
          loading={running === "closed"}
          onClick={() => change({ id, action: "closed" })}
        >
          {t("prices.refused")}
        </Button>
      </div>
    </li>
  );
}
