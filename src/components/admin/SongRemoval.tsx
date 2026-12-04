"use client";

import { Ban, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useMemo, useRef } from "react";
import type { AdminFormState } from "@/app/actions/admin";
import { removeSongAction, restoreSongAdminAction } from "@/app/actions/adminSongs";
import { NoteField } from "@/components/moderation/NoteField";
import { submitWithButton } from "@/components/moderation/ReviewForm";
import { BUTTON_DANGER_OUTLINE, BUTTON_PRIMARY } from "@/components/ui/styles";
import { Result } from "./AccountForms";

const INITIAL: AdminFormState = { error: null, done: null, reauth: false, attempt: 0 };

/**
 * « Retirer » ou, sur une chanson retirée, « Rétablir » (spec 2026-12-04 § 5.3). Un seul composant et un seul état :
 * le message du résultat reste affiché quand le formulaire laisse place à l'autre.
 */
export function SongRemoval({ songId, removed, reasonMax }: { songId: string; removed: boolean; reasonMax: number }) {
  const t = useTranslations("admin.songs.removal");
  const action = useMemo(() => (removed ? restoreSongAdminAction : removeSongAction).bind(null, songId), [removed, songId]);
  const [state, formAction, pending] = useActionState(action, INITIAL);
  const heading = useRef<HTMLHeadingElement>(null);
  const reason = useRef<HTMLTextAreaElement>(null);

  // Le bouton cliqué a perdu le focus (désactivé, puis remplacé) : le motif refusé le reprend, sinon le titre.
  useEffect(() => {
    if (state.attempt === 0) return;
    (state.error && reason.current ? reason : heading).current?.focus();
  }, [state]);

  return (
    <section aria-labelledby="song-removal" className="rounded-lg bg-card p-4">
      <h2 id="song-removal" ref={heading} tabIndex={-1} className="text-lg font-medium">
        {t("title")}
      </h2>
      <Result retour={`/admin/chansons/${songId}`} state={state} />
      <form
        key={removed ? "restore" : "remove"}
        action={formAction}
        onSubmit={submitWithButton(formAction)}
        noValidate
        className="mt-3 flex flex-col items-start gap-3"
      >
        {removed ? (
          <>
            <p className="text-ink-2">{t("restoreBody")}</p>
            <button type="submit" disabled={pending} className={BUTTON_PRIMARY}>
              <RotateCcw aria-hidden="true" className="size-4" />
              {t("restore")}
            </button>
          </>
        ) : (
          <>
            <div className="w-full">
              <NoteField ref={reason} id="remove-reason" name="reason" label={t("reason")} hint={t("reasonHint")} required maxLength={reasonMax} />
            </div>
            <button type="submit" disabled={pending} className={BUTTON_DANGER_OUTLINE}>
              <Ban aria-hidden="true" className="size-4" />
              {t("remove")}
            </button>
          </>
        )}
      </form>
    </section>
  );
}
