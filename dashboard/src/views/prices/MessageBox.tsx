"use client";

import { Copy, ExternalLink } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button, buttonClass } from "@/components/ui/Button";
import { httpsUrl } from "@/lib/url";

/** The text to send, and their post to send it from. Nothing here sends: the user presses send there. */
export function MessageBox({ text, url }: { text: string; url: string }) {
  const { t } = useTranslation();
  const target = httpsUrl(url);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast(t("prices.copied"));
    } catch {
      toast.error(t("leads.reply.copyFailed"));
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <p dir="rtl" className="rounded-lg bg-muted p-3 whitespace-pre-line">
        {text}
      </p>
      <div className="flex flex-wrap gap-2">
        {target && (
          <a
            href={target}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void copy()}
            className={buttonClass("primary")}
          >
            <ExternalLink aria-hidden />
            {t("prices.copyAndOpen")}
          </a>
        )}
        <Button icon={<Copy />} onClick={copy}>
          {t("common.copy")}
        </Button>
      </div>
    </div>
  );
}
