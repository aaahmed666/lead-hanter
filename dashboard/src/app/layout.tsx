import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { createI18n, dirOf, toLang } from "@/i18n";
import { COOKIES } from "@/lib/constants";
import { AppProviders } from "@/providers/AppProviders";
import { ViewerProvider } from "@/providers/ViewerProvider";
import { viewerOf } from "@/server/team";
import { JoinView } from "@/views/join/JoinView";
import "./globals.css";

const readLang = async () => toLang((await cookies()).get(COOKIES.LANG)?.value);

export async function generateMetadata(): Promise<Metadata> {
  const { t } = createI18n(await readLang());
  return { title: t("app.name"), description: t("app.description"), robots: { index: false, follow: false } };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await readLang();
  const theme = (await cookies()).get(COOKIES.THEME)?.value === "dark" ? "dark" : "light";
  const viewer = viewerOf(await headers());
  return (
    <html lang={lang} dir={dirOf(lang)} data-theme={theme} suppressHydrationWarning>
      <body>
        <AppProviders key={lang} lang={lang}>
          {viewer ? (
            <ViewerProvider viewer={viewer}>
              <AppShell>{children}</AppShell>
            </ViewerProvider>
          ) : (
            <JoinView />
          )}
        </AppProviders>
      </body>
    </html>
  );
}
