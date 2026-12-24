"use client";

import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";

const COMMAND = "source .venv/bin/activate && python main.py --interactive";

export function RunCommand() {
  const { t } = useTranslation();
  const copy = async () => {
    await navigator.clipboard.writeText(COMMAND);
    toast(t("search.run.copied"));
  };
  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <code dir="ltr" className="min-w-0 rounded-lg bg-muted px-3 py-2 text-start break-words">
        {COMMAND}
      </code>
      <Button icon={<Copy />} onClick={copy}>
        {t("search.run.copy")}
      </Button>
    </div>
  );
}
