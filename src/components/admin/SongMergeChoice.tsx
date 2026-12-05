"use client";

import { Check, Merge } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { AdminFormState } from "@/app/actions/admin";
import { mergeSongsAction } from "@/app/actions/adminSongs";
import { submitWithButton } from "@/components/moderation/ReviewForm";
import { useActionGuard } from "@/components/system/useActionGuard";
import { BUTTON_DANGER, BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui/styles";
import { Result } from "./AccountForms";
import { mergeHref } from "@/lib/admin/duplicateHrefs";

const INITIAL: AdminFormState = { error: null, done: null, reauth: false, attempt: 0 };

interface Choice {
  keepId: string;
  otherIds: string[];
  /** Page de la liste globale d'où l'on vient ; nul depuis la fiche d'un artiste. */
  page: number | null;
  /** Numéro de la version, comme au-dessus de ses paroles. */
  version: string;
}

/** « Garder celle-ci », en deux temps : le bouton ouvre la confirmation. */
export function SongMergeChoice(choice: Choice) {
  const t = useTranslations("admin.songs.merge");
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  if (!open) {
    return (
      <button
        ref={trigger}
        type="button"
        aria-label={t("keepNamed", { n: choice.version })}
        onClick={() => setOpen(true)}
        className={`${BUTTON_PRIMARY} min-h-12`}
      >
        <Check aria-hidden="true" className="size-4" />
        {t("keep")}
      </button>
    );
  }

  return (
    <Confirm
      {...choice}
      onCancel={() => {
        flushSync(() => setOpen(false));
        trigger.current?.focus();
      }}
    />
  );
}

function Confirm({ keepId, otherIds, page, version, onCancel }: Choice & { onCancel: () => void }) {
  const t = useTranslations("admin.songs.merge");
  const { guardState } = useActionGuard();
  const action = useMemo(
    () => guardState(mergeSongsAction.bind(null, keepId, otherIds, page)),
    [guardState, keepId, otherIds, page],
  );
  const [state, formAction, pending] = useActionState(action, INITIAL);
  const title = useRef<HTMLParagraphElement>(null);
  const titleId = `merge-confirm-${version}`;

  // À l'ouverture, puis après un refus (le bouton désactivé a perdu le focus).
  useEffect(() => {
    title.current?.focus();
  }, [state]);

  return (
    <div role="group" aria-labelledby={titleId} className="rounded-lg border border-error p-3">
      <p id={titleId} ref={title} tabIndex={-1} className="font-medium">
        {t("confirmBody", { n: version })}
      </p>
      <Result retour={mergeHref([keepId, ...otherIds], page)} state={state} />
      <form action={formAction} onSubmit={submitWithButton(formAction)} className="mt-3 flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={BUTTON_DANGER}>
          <Merge aria-hidden="true" className="size-4" />
          {t("confirm")}
        </button>
        <button type="button" onClick={onCancel} disabled={pending} className={`${BUTTON_SECONDARY} disabled:opacity-60`}>
          {t("cancel")}
        </button>
      </form>
    </div>
  );
}
