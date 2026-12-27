"use client";

import { Check, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup";
import { askMessage } from "@/lib/pricing";
import { TASK_CODES, type PricesPage } from "@/types/providers";
import { MessageBox } from "./MessageBox";
import { ProviderPost } from "./ProviderPost";
import { useProviderChange } from "./useProviderChange";

export function AskCard({ provider }: { provider: PricesPage["queue"][number] }) {
  const { t } = useTranslation();
  const [task, setTask] = useState(provider.task);
  const { change, isPending, running } = useProviderChange();
  const tasks = useMemo(() => TASK_CODES.map((value) => ({ value, label: t(`prices.task.${value}`) })), [t]);
  return (
    <li className="flex flex-col gap-4 border-t border-line p-4 first:border-t-0 sm:p-6">
      <ProviderPost provider={provider} />
      <ChoiceGroup label={t("prices.askAbout")} value={task} options={tasks} onChange={setTask} />
      <MessageBox text={askMessage(task)} url={provider.url} />
      <div className="flex flex-wrap gap-2">
        <Button
          icon={<Check />}
          disabled={isPending}
          loading={running === "asked"}
          onClick={() => change({ id: provider.id, action: "asked", task })}
        >
          {t("prices.asked")}
        </Button>
        <Button
          variant="quiet"
          icon={<X />}
          disabled={isPending}
          loading={running === "closed"}
          onClick={() => change({ id: provider.id, action: "closed" })}
        >
          {t("prices.notSuitable")}
        </Button>
      </div>
    </li>
  );
}
