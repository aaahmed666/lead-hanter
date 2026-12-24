"use client";

import { Copy, Link2Off, UserPlus, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Card, cardClass } from "@/components/ui/Card";
import { ErrorMessage, Skeleton } from "@/components/ui/states";
import { errorKey } from "@/lib/api";
import { isMemberName } from "@/lib/team";
import { useRemoveMember, useSaveMember, useTeam } from "@/services/team";

/** The link is a key: whoever has it gets in as this person. */
function CopyLink({ link }: { link: string }) {
  const { t } = useTranslation();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast(t("team.linkCopied"));
    } catch {
      toast.error(t("leads.reply.copyFailed"));
    }
  };
  return (
    <Button icon={<Copy />} onClick={copy}>
      {t("team.copyLink")}
    </Button>
  );
}

/** The people who work on the same leads from another machine. */
export function TeamCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const team = useTeam();
  const save = useSaveMember();
  const remove = useRemoveMember();
  const busy = save.isPending || remove.isPending;

  const create = async (name: string) => {
    setError(null);
    try {
      await save.mutateAsync(name);
      if (field.current) field.current.value = "";
      router.refresh();
    } catch (reason) {
      setError(t(errorKey(reason)));
      field.current?.focus();
    }
  };
  const add = (event: FormEvent) => {
    event.preventDefault();
    const name = field.current?.value.trim() ?? "";
    if (busy) return;
    if (isMemberName(name) && !team.data?.members.some((member) => member.name === name))
      return void create(name);
    setError(t(isMemberName(name) ? "team.exists" : "errors.invalid_name"));
    field.current?.focus();
  };
  const press = async (name: string) => {
    if (removing !== name) return setRemoving(name);
    try {
      await remove.mutateAsync(name);
      setRemoving(null);
      toast(t("team.removed", { name }));
      router.refresh();
    } catch (reason) {
      toast.error(t(errorKey(reason)));
    }
  };

  if (team.isPending) return <Skeleton className="h-48 w-full rounded-xl" />;
  if (team.isError)
    return (
      <Card>
        <ErrorMessage error={team.error} onRetry={() => void team.refetch()} retrying={team.isFetching} />
      </Card>
    );
  return (
    <section className={`${cardClass} flex flex-col gap-4 p-4 sm:p-6`}>
      <div>
        <h2 className="text-lg font-semibold">{t("team.title")}</h2>
        <p className="max-w-prose text-soft">{t("team.hint")}</p>
        {team.data.members.some(({ link }) => !link) && (
          <p className="max-w-prose text-soft">
            {t("team.notShared")}{" "}
            <code dir="ltr" className="font-semibold text-ink">
              pnpm share
            </code>
          </p>
        )}
      </div>
      {team.data.members.length > 0 && (
        <ul>
          {team.data.members.map(({ name, link }) => (
            <li
              key={name}
              className="flex flex-wrap items-center gap-2 border-t border-line py-2 first:border-t-0"
            >
              <bdi className="me-auto font-semibold">{name}</bdi>
              {link && <CopyLink link={link} />}
              <Button
                variant="quiet"
                icon={<Link2Off />}
                disabled={busy}
                loading={save.isPending && save.variables === name}
                onClick={() => void create(name)}
              >
                {t("team.newLink")}
              </Button>
              <Button
                variant="quiet"
                icon={<UserX />}
                disabled={busy}
                loading={remove.isPending && remove.variables === name}
                onClick={() => void press(name)}
              >
                {t(removing === name ? "team.confirmRemove" : "team.remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} noValidate className="flex flex-col gap-2">
        <label htmlFor={`${id}-name`}>{t("team.name")}</label>
        <div className="flex flex-wrap gap-2">
          <input
            ref={field}
            id={`${id}-name`}
            maxLength={30}
            autoComplete="off"
            aria-invalid={error !== null}
            aria-describedby={error ? `${id}-error` : undefined}
            className="min-h-10 w-full rounded-lg border border-line bg-sheet px-3 aria-invalid:border-warn sm:w-72"
          />
          <Button type="submit" icon={<UserPlus />} disabled={busy} loading={save.isPending}>
            {t("team.add")}
          </Button>
        </div>
        {error && (
          <p id={`${id}-error`} role="alert" className="text-warn">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
