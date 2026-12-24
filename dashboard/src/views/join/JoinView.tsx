"use client";

import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/ui/Card";
import { Message, Skeleton } from "@/components/ui/states";
import { errorKey } from "@/lib/api";
import { useJoin } from "@/services/team";

/**
 * Shown in place of every page to someone from outside. Their own link carries a key after the #, which browsers
 * send to no server and write in no log. It is traded once for a cookie, then taken out of the address.
 */
export function JoinView() {
  const { t } = useTranslation();
  const { mutate, isPending, isSuccess, error } = useJoin();
  const asked = useRef(false);

  // Another link pasted over this one changes only the part after the #, which loads nothing by itself.
  useEffect(() => {
    const again = () => location.reload();
    addEventListener("hashchange", again);
    return () => removeEventListener("hashchange", again);
  }, []);
  useEffect(() => {
    const key = location.hash.slice(1);
    if (!key || asked.current) return;
    asked.current = true;
    mutate(key, {
      onSuccess: () => {
        history.replaceState(null, "", location.pathname + location.search);
        // A whole new page: a refresh in place stayed blank when it came through Cloudflare.
        location.reload();
      },
    });
  }, [mutate]);

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md place-items-center p-4">
      <Card className="w-full">
        {isPending || isSuccess ? (
          <div role="status" aria-label={t("common.loading")} className="flex flex-col gap-3 p-8">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-full" />
          </div>
        ) : (
          <div role={error ? "alert" : undefined}>
            <Message title={t("app.name")}>
              <p className="text-soft">{t(error ? errorKey(error) : "join.hint")}</p>
            </Message>
          </div>
        )}
      </Card>
    </main>
  );
}
