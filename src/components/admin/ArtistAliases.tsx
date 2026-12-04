"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useMemo, useRef, useState } from "react";
import { addAliasAction, removeAliasAction } from "@/app/actions/adminArtists";
import { TextField } from "@/components/form/TextField";
import { submitWithButton } from "@/components/moderation/ReviewForm";
import { Badge } from "@/components/ui/Badge";
import { Bidi } from "@/components/ui/Bidi";
import { BUTTON_DANGER_OUTLINE, BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui/styles";
import type { AdminArtist } from "@/lib/admin/artistQueries";
import { isolate } from "@/lib/text/isolate";
import { ARTIST_INITIAL, ArtistResult } from "./ArtistRename";

type Alias = AdminArtist["aliases"][number];

/** Alias d'un artiste (spec 2026-12-04 § 6.2) : un résultat près de la liste pour les retraits, un près du champ. */
export function ArtistAliases({ artistId, aliases }: { artistId: string; aliases: Alias[] }) {
  const t = useTranslations("admin.artists");
  const remove = useMemo(() => removeAliasAction.bind(null, artistId), [artistId]);
  const add = useMemo(() => addAliasAction.bind(null, artistId), [artistId]);
  const [removal, removeFormAction, removing] = useActionState(remove, ARTIST_INITIAL);
  const [addition, addFormAction, adding] = useActionState(add, ARTIST_INITIAL);
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);

  // La ligne retirée a emporté le focus : le titre le reprend.
  useEffect(() => {
    if (removal.attempt > 0) heading.current?.focus();
  }, [removal]);

  // Le champ reprend le focus ; une réussite le vide.
  useEffect(() => {
    if (addition.attempt === 0) return;
    if (!addition.error) form.current?.reset();
    // Par nom : React ajoute au formulaire des `input` cachés, avant le champ.
    form.current?.querySelector<HTMLInputElement>('input[name="alias"]')?.focus();
  }, [addition]);

  return (
    <section aria-labelledby="artist-aliases" className="rounded-lg bg-card px-4 py-3">
      <h3 id="artist-aliases" ref={heading} tabIndex={-1} className="text-lg font-medium">
        {t("page.aliases")}
      </h3>
      <ArtistResult artistId={artistId} state={removal} />
      {aliases.length === 0 ? (
        <p className="mt-2 text-ink-2">{t("aliasCount", { count: 0, n: "0" })}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line-subtle">
          {aliases.map((alias) => (
            <AliasRow key={alias.name} alias={alias} pending={removing} formAction={removeFormAction} />
          ))}
        </ul>
      )}
      <ArtistResult artistId={artistId} state={addition} />
      <form
        ref={form}
        action={addFormAction}
        onSubmit={submitWithButton(addFormAction)}
        noValidate
        className="mt-3 flex flex-col items-start gap-3"
      >
        <TextField className="w-full" label={t("alias.field")} name="alias" dir="auto" autoComplete="off" />
        <button type="submit" disabled={adding} className={BUTTON_PRIMARY}>
          <Plus aria-hidden="true" className="size-4" />
          {t("alias.add")}
        </button>
      </form>
    </section>
  );
}

/** Un alias dont le retrait supprime une redirection se retire en deux temps : un import pourrait recréer l'ancien artiste. */
function AliasRow({ alias, pending, formAction }: { alias: Alias; pending: boolean; formAction: (data: FormData) => void }) {
  const t = useTranslations("admin.artists");
  const [open, setOpen] = useState(false);
  const warningId = useId();
  const warning = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // Ne rendre le focus à « Retirer » qu'après « Annuler ».
  const cancelled = useRef(false);
  const label = t("alias.removeNamed", { alias: isolate(alias.name) });

  useEffect(() => {
    if (open) warning.current?.focus();
    else if (cancelled.current) trigger.current?.focus();
    cancelled.current = false;
  }, [open]);

  const submit = (
    <button type="submit" disabled={pending} aria-label={label} className={alias.redirected ? BUTTON_DANGER_OUTLINE : BUTTON_SECONDARY}>
      <Trash2 aria-hidden="true" className="size-4" />
      {t("alias.remove")}
    </button>
  );
  const form = { action: formAction, onSubmit: submitWithButton(formAction) };

  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-2 wrap-anywhere">
          <Bidi>{alias.name}</Bidi>
          {alias.fromMerge ? <Badge>{t("page.fromMerge")}</Badge> : null}
        </span>
        {!alias.redirected ? (
          <form {...form}>
            <input type="hidden" name="alias" value={alias.name} />
            {submit}
          </form>
        ) : open ? null : (
          <button ref={trigger} type="button" disabled={pending} aria-label={label} onClick={() => setOpen(true)} className={BUTTON_SECONDARY}>
            <Trash2 aria-hidden="true" className="size-4" />
            {t("alias.remove")}
          </button>
        )}
      </div>
      {alias.redirected && open ? (
        <form {...form} role="group" aria-labelledby={warningId} className="mt-2 rounded-lg border border-error p-3">
          <input type="hidden" name="alias" value={alias.name} />
          <p id={warningId} ref={warning} tabIndex={-1}>
            {t("alias.redirectWarning")}
            {alias.oldAddress ? ` ${t("alias.oldAddressWarning")}` : null}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {submit}
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                cancelled.current = true;
                setOpen(false);
              }}
              className={BUTTON_SECONDARY}
            >
              {t("alias.cancel")}
            </button>
          </div>
        </form>
      ) : null}
    </li>
  );
}
