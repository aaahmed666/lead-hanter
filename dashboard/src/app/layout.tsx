import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { createI18n, dirOf, toLang } from "@/i18n";
import { COOKIES } from "@/lib/constants";
import { AppProviders } from "@/providers/AppProviders";
import "./globals.css";

const readLang = async () => toLang((await cookies()).get(COOKIES.LANG)?.value);

export async function generateMetadata(): Promise<Metadata> {
  const { t } = createI18n(await readLang());
  return { title: t("app.name"), description: t("app.description"), robots: { index: false, follow: false } };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await readLang();
  const theme = (await cookies()).get(COOKIES.THEME)?.value === "dark" ? "dark" : "light";
  return (
    <html lang={lang} dir={dirOf(lang)} data-theme={theme} suppressHydrationWarning>
      <body>
        <AppProviders key={lang} lang={lang}>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
