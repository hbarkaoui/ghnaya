"use client";

import { Merge } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type ReactNode, useActionState, useEffect, useMemo, useRef } from "react";
import type { AdminFormState } from "@/app/actions/admin";
import { mergeArtistsAction } from "@/app/actions/adminArtists";
import { submitWithButton } from "@/components/moderation/ReviewForm";
import { useActionGuard } from "@/components/system/useActionGuard";
import { BUTTON_DANGER, BUTTON_SECONDARY } from "@/components/ui/styles";
import { Result } from "./AccountForms";

const INITIAL: AdminFormState = { error: null, done: null, reauth: false, attempt: 0 };

interface Confirmation {
  mergedId: string;
  mergedNames: ReactNode;
  keptNames: ReactNode;
  songCount: number;
}

/**
 * « Absorber un autre artiste » (spec 2026-12-04 § 6.3) : la confirmation de l'artiste choisi (`?absorber=`), puis la
 * recherche et ses résultats (`children`, rendus par le serveur).
 */
export function ArtistMerge({ keepId, confirmation, children }: { keepId: string; confirmation: Confirmation | null; children: ReactNode }) {
  const t = useTranslations("admin.artists.merge");
  const heading = useRef<HTMLHeadingElement>(null);
  // Ne déplacer le focus ici qu'après « Annuler », jamais au premier affichage ni après la fusion.
  const cancelled = useRef(false);

  useEffect(() => {
    if (!confirmation && cancelled.current) heading.current?.focus();
    cancelled.current = false;
  }, [confirmation]);

  return (
    // `id` : la recherche, qui recharge la page, revient ici.
    <section id="artist-merge" aria-labelledby="artist-merge-title" className="mt-8 rounded-lg bg-card px-4 py-3">
      <h3 id="artist-merge-title" ref={heading} tabIndex={-1} className="text-lg font-medium">
        {t("title")}
      </h3>
      <p className="mt-1 text-ink-2">{t("body")}</p>
      {confirmation ? (
        <Confirm
          key={confirmation.mergedId}
          keepId={keepId}
          {...confirmation}
          onCancel={() => {
            cancelled.current = true;
          }}
        />
      ) : null}
      {children}
    </section>
  );
}

/** Un seul envoi par confirmation, comme `SongBulk` : la fusion ne s'annule pas. */
function Confirm({ keepId, mergedId, mergedNames, keptNames, songCount, onCancel }: Confirmation & { keepId: string; onCancel: () => void }) {
  const t = useTranslations("admin.artists.merge");
  const { guardState } = useActionGuard();
  const action = useMemo(() => guardState(mergeArtistsAction.bind(null, keepId, mergedId)), [guardState, keepId, mergedId]);
  const [state, formAction, pending] = useActionState(action, INITIAL);
  const title = useRef<HTMLHeadingElement>(null);
  // `disabled={pending}` arrive trop tard pour un second envoi dans le même tour.
  const sending = useRef(false);
  const submit = submitWithButton(formAction);
  const href = `/admin/artistes/${keepId}`;

  // À l'ouverture, puis après un refus (le bouton désactivé a perdu le focus).
  useEffect(() => {
    title.current?.focus();
  }, [state]);

  // Sur `pending` et non `state` : après un échec réseau, l'état reste le même.
  useEffect(() => {
    if (!pending) sending.current = false;
  }, [pending]);

  return (
    <div role="group" aria-labelledby="merge-confirm" className="mt-3 rounded-lg border border-error p-4">
      <h4 id="merge-confirm" ref={title} tabIndex={-1} className="font-medium">
        {t("confirmTitle")}
      </h4>
      <dl className="mt-3 grid gap-3 wrap-anywhere md:grid-cols-2">
        <div>
          <dt className="text-sm text-ink-2">{t("merged")}</dt>
          <dd>{mergedNames}</dd>
        </div>
        <div>
          <dt className="text-sm text-ink-2">{t("kept")}</dt>
          <dd>{keptNames}</dd>
        </div>
      </dl>
      <p className="mt-3">{t("moved", { count: songCount, n: String(songCount) })}</p>
      <p className="mt-1 font-medium text-error">{t("irreversible")}</p>
      <Result retour={`${href}?absorber=${mergedId}`} state={state} />
      <form
        action={formAction}
        onSubmit={(event) => {
          if (sending.current) return event.preventDefault();
          sending.current = true;
          submit(event);
        }}
        className="mt-3 flex flex-wrap gap-3"
      >
        <button type="submit" disabled={pending} className={BUTTON_DANGER}>
          <Merge aria-hidden="true" className="size-4" />
          {t("confirm")}
        </button>
        <Link
          href={href}
          aria-disabled={pending}
          // La fusion partie ne s'arrête plus : « Annuler » ne doit pas le laisser croire.
          onClick={(event) => (pending ? event.preventDefault() : onCancel())}
          className={`${BUTTON_SECONDARY} aria-disabled:cursor-not-allowed aria-disabled:opacity-60`}
        >
          {t("cancel")}
        </Link>
      </form>
    </div>
  );
}
