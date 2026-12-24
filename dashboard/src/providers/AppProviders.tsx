"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { Toaster } from "sonner";
import { createI18n, dirOf, type Lang } from "@/i18n";
import { RequestError } from "@/lib/api";

/** The session ended, so the page is asked for again and says how to come back. */
const onError = (error: unknown) => {
  if (error instanceof RequestError && error.code === "signed_out") location.reload();
};

export function AppProviders({ lang, children }: { lang: Lang; children: ReactNode }) {
  const [i18n] = useState(() => createI18n(lang));
  const [client] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError }),
        mutationCache: new MutationCache({ onError }),
        defaultOptions: { queries: { retry: 1 } },
      }),
  );
  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        {children}
        <Toaster
          position="bottom-center"
          dir={dirOf(lang)}
          toastOptions={{
            unstyled: true,
            classNames: {
              toast:
                "flex w-full items-center gap-3 rounded-md bg-ink px-4 py-3 font-sans text-sm text-sheet",
              actionButton: "ms-auto min-h-8 px-2 font-semibold underline underline-offset-4",
            },
          }}
        />
      </QueryClientProvider>
    </I18nextProvider>
  );
}
