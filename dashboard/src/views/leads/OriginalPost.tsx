"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/states";
import { highlightParts } from "@/lib/arabic";
import { embedOf, heightFromMessage, type Embed } from "@/lib/embed";
import type { Lead } from "@/types";

const watchTheme = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
};
const readTheme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

function SavedText({ text, matcher }: { text: string; matcher: RegExp | null }) {
  const parts = useMemo(() => highlightParts(text, matcher), [text, matcher]);
  return (
    <p dir="auto" className="text-base leading-loose break-words">
      {parts.map((part, index) =>
        part.match ? (
          <mark key={index} className="box-decoration-clone rounded-sm bg-marker px-1 text-ink">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}

function EmbedFrame({ embed, title }: { embed: Embed; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(embed.height);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const { origin } = new URL(embed.src);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return;
      const reported = heightFromMessage(event.data);
      if (reported) setHeight(reported);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [embed.src]);

  return (
    <div className="relative w-full max-w-[550px]">
      {!loaded && <Skeleton className="absolute inset-0 rounded-xl" />}
      <iframe
        ref={frame}
        src={embed.src}
        title={title}
        height={height}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        allow="encrypted-media; fullscreen"
        onLoad={() => setLoaded(true)}
        className="relative block w-full rounded-xl [color-scheme:light]"
      />
    </div>
  );
}

/** The post as its platform shows it, untranslated. The saved text stands in where there is no embed. */
export function OriginalPost({ lead, matcher }: { lead: Lead; matcher: RegExp | null }) {
  const { t, i18n } = useTranslation();
  const theme = useSyncExternalStore(watchTheme, readTheme, () => "light" as const);
  const unavailable = lead.availability === "gone" || lead.availability === "private";
  const embed = useMemo(
    () => (unavailable ? null : embedOf(lead, i18n.language, theme)),
    [i18n.language, lead, theme, unavailable],
  );
  if (!embed) return <SavedText text={lead.text} matcher={matcher} />;
  const platform = t(`platform.${lead.platform}`, { defaultValue: lead.platform });
  return (
    <div className="flex flex-col items-center gap-3">
      <EmbedFrame key={embed.src} embed={embed} title={t("leads.post.frame", { platform })} />
      <details className="w-full max-w-[550px] text-soft">
        <summary className="min-h-8 cursor-pointer text-xs hover:text-ink">
          {t("leads.post.savedText")}
        </summary>
        <div className="mt-2 rounded-lg bg-muted p-4 text-ink">
          <SavedText text={lead.text} matcher={matcher} />
        </div>
      </details>
    </div>
  );
}
