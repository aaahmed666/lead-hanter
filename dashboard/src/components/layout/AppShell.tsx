"use client";

import {
  ChartColumn,
  HandCoins,
  Inbox,
  Languages,
  ListChecks,
  ListTodo,
  Search,
  Sun,
  SunMoon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { COOKIES } from "@/lib/constants";
import { useViewer } from "@/providers/ViewerProvider";

const LINKS = [
  { name: "today", icon: Sun },
  { name: "tasks", icon: ListChecks },
  { name: "leads", icon: Inbox },
  { name: "pipeline", icon: ListTodo },
  { name: "prices", icon: HandCoins },
  { name: "report", icon: ChartColumn },
  { name: "search", icon: Search },
] as const;
const CONTAINER = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";
const remember = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
};

export function AppShell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const pathname = usePathname();
  const router = useRouter();
  const { owner } = useViewer();
  const links = LINKS.filter((link) => owner || link.name !== "search");

  const switchLanguage = () => {
    remember(COOKIES.LANG, i18n.language === "ar" ? "en" : "ar");
    router.refresh();
  };
  const switchTheme = () => {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    remember(COOKIES.THEME, root.dataset.theme);
  };

  return (
    <div className="min-h-dvh pb-16">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-2">
        {t("app.skip")}
      </a>
      <header className="sticky top-0 z-10 border-b border-line bg-sheet">
        <div className={`${CONTAINER} flex flex-wrap items-center gap-x-2 gap-y-1 py-2 sm:gap-x-8`}>
          <span className="text-lg font-bold">{t("app.name")}</span>
          <nav
            aria-label={t("nav.label")}
            className="order-last grid w-full auto-cols-fr grid-flow-col gap-1 md:order-none md:flex md:w-auto"
          >
            {links.map(({ name, icon: Icon }) => (
              <Link
                key={name}
                href={`/${name}`}
                aria-current={pathname.startsWith(`/${name}`) ? "page" : undefined}
                className="flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-xs font-medium md:flex-row md:gap-2 md:px-3 md:text-sm text-soft hover:bg-muted hover:text-ink aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent"
              >
                <Icon aria-hidden className="size-4" />
                {t(`nav.${name}`)}
              </Link>
            ))}
          </nav>
          <div className="ms-auto flex gap-1">
            <Button variant="quiet" onClick={switchLanguage} icon={<Languages />}>
              <span className="sr-only sm:not-sr-only">{t("prefs.language")}</span>
            </Button>
            <Button variant="quiet" onClick={switchTheme} icon={<SunMoon />} aria-label={t("prefs.theme")} />
          </div>
        </div>
      </header>
      <main id="content" className={`${CONTAINER} pt-6 sm:pt-8`}>
        {children}
      </main>
    </div>
  );
}
