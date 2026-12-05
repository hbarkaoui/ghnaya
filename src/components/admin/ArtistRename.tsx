"use client";

import { Save } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useMemo, useRef } from "react";
import { type ArtistFormState, renameArtistAction } from "@/app/actions/adminArtists";
import { TextField } from "@/components/form/TextField";
import { submitWithButton } from "@/components/moderation/ReviewForm";
import { BUTTON_PRIMARY } from "@/components/ui/styles";
import { Result } from "./AccountForms";

export const ARTIST_INITIAL: ArtistFormState = { error: null, done: null, reauth: false, attempt: 0, takenBy: null };

/** Résultat d'un essai. Un nom porté ailleurs propose la fusion, depuis la fiche de l'artiste qui le porte. */
export function ArtistResult({ artistId, state }: { artistId: string; state: ArtistFormState }) {
  const t = useTranslations("admin.artists.merge");
  return (
    <>
      <Result retour={`/admin/artistes/${artistId}`} state={state} />
      {state.takenBy ? (
        <Link
          href={`/admin/artistes/${state.takenBy}?absorber=${artistId}`}
          className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4"
        >
          {t("withTaken")}
        </Link>
      ) : null}
    </>
  );
}

/** Noms arabe et latin (spec 2026-12-04 § 6.2). `submitWithButton` : un refus garde la saisie. */
export function ArtistRename({ artistId, nameAr, nameLatin }: { artistId: string; nameAr: string | null; nameLatin: string | null }) {
  const t = useTranslations("admin.artists.rename");
  const action = useMemo(() => renameArtistAction.bind(null, artistId), [artistId]);
  const [state, formAction, pending] = useActionState(action, ARTIST_INITIAL);
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);

  // Le bouton cliqué a perdu le focus (désactivé) : un refus le rend à la saisie, une réussite au titre.
  useEffect(() => {
    if (state.attempt === 0) return;
    // Par nom : React ajoute au formulaire des `input` cachés, avant les champs.
    (state.error ? form.current?.querySelector<HTMLInputElement>('input[name="nameAr"]') : heading.current)?.focus();
  }, [state]);

  return (
    <section aria-labelledby="artist-rename" className="rounded-lg bg-card px-4 py-3">
      <h3 id="artist-rename" ref={heading} tabIndex={-1} className="text-lg font-medium">
        {t("title")}
      </h3>
      <p className="mt-1 text-ink-2">{t("hint")}</p>
      <ArtistResult artistId={artistId} state={state} />
      <form
        // Après un renommage, les champs repartent des noms tels qu'enregistrés.
        key={JSON.stringify([nameAr, nameLatin])}
        ref={form}
        action={formAction}
        onSubmit={submitWithButton(formAction)}
        noValidate
        className="mt-3 flex flex-col items-start gap-3"
      >
        <TextField className="w-full" label={t("nameAr")} name="nameAr" dir="rtl" lang="ar" autoComplete="off" defaultValue={nameAr ?? ""} />
        <TextField className="w-full" label={t("nameLatin")} name="nameLatin" dir="ltr" autoComplete="off" defaultValue={nameLatin ?? ""} />
        <button type="submit" disabled={pending} className={BUTTON_PRIMARY}>
          <Save aria-hidden="true" className="size-4" />
          {t("submit")}
        </button>
      </form>
    </section>
  );
}
