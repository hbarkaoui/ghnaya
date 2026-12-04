"use client";

import { Ban, CircleCheck, LogIn, RotateCcw, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import {
  type AdminFormState,
  closeAction,
  liftAction,
  reconnectAction,
  setRolesAction,
  suspendAction,
} from "@/app/actions/admin";
import { Checkbox } from "@/components/form/Checkbox";
import { FormError } from "@/components/form/FormError";
import { TextField } from "@/components/form/TextField";
import { NoteField } from "@/components/moderation/NoteField";
import { submitWithButton } from "@/components/moderation/ReviewForm";
import { BUTTON_DANGER, BUTTON_DANGER_OUTLINE, BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui/styles";

/** Formulaires de la fiche d'un compte (spec 2026-12-04 § 4.2). `submitWithButton` : un refus garde la saisie. */

const INITIAL: AdminFormState = { error: null, done: null, reauth: false, attempt: 0 };
const CARD = "rounded-lg bg-card p-4";
const TITLE = "text-lg font-medium";

/** Résultat d'un essai : fait, refusé, ou connexion trop ancienne (spec § 4.3), qui ramène ensuite à `retour`. */
export function Result({ retour, state }: { retour: string; state: AdminFormState }) {
  const t = useTranslations("admin.reauth");
  return (
    <>
      {/* Région toujours présente : un message qui y arrive est annoncé. */}
      <div role="status">
        {state.done ? (
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-success-soft px-3 py-2 text-success">
            <CircleCheck aria-hidden="true" className="mt-1 size-4 shrink-0" />
            <span>{state.done}</span>
          </p>
        ) : null}
      </div>
      {state.error ? (
        <div key={state.attempt} role="alert" className="mt-3">
          <FormError>{state.error}</FormError>
        </div>
      ) : null}
      {state.reauth ? (
        <div key={state.attempt} className="mt-3 rounded-lg bg-warning-soft p-3">
          <p role="alert" className="text-warning">
            {t("body")}
          </p>
          <form action={reconnectAction.bind(null, retour)} className="mt-3">
            <button type="submit" className={`${BUTTON_SECONDARY} bg-card`}>
              <LogIn aria-hidden="true" className="size-4 rtl:-scale-x-100" />
              {t("action")}
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}

export function RolesForm({ userId, moderator, animator }: { userId: string; moderator: boolean; animator: boolean }) {
  const t = useTranslations("admin.forms");
  const action = useMemo(() => setRolesAction.bind(null, userId), [userId]);
  const [state, formAction, pending] = useActionState(action, INITIAL);

  return (
    <section aria-labelledby="account-roles" className={CARD}>
      <h2 id="account-roles" className={TITLE}>
        {t("rolesTitle")}
      </h2>
      <Result retour={`/admin/comptes/${userId}`} state={state} />
      <form action={formAction} onSubmit={submitWithButton(formAction)} className="mt-2 flex flex-col items-start gap-1">
        <Checkbox label={t("moderator")} name="moderator" defaultChecked={moderator} />
        <Checkbox label={t("animator")} name="animator" defaultChecked={animator} />
        <button type="submit" disabled={pending} className={`mt-2 ${BUTTON_PRIMARY}`}>
          <Save aria-hidden="true" className="size-4" />
          {t("save")}
        </button>
      </form>
    </section>
  );
}

/**
 * « Suspendre » ou, sur un compte suspendu, « Rétablir ». Un seul composant et un seul état : le message du
 * résultat reste affiché quand le formulaire laisse place à l'autre.
 */
export function SuspensionForm({ userId, suspended, reasonMax }: { userId: string; suspended: boolean; reasonMax: number }) {
  const t = useTranslations("admin.forms");
  const action = useMemo(() => (suspended ? liftAction : suspendAction).bind(null, userId), [suspended, userId]);
  const [state, formAction, pending] = useActionState(action, INITIAL);
  const heading = useRef<HTMLHeadingElement>(null);
  const reason = useRef<HTMLTextAreaElement>(null);

  // Le bouton cliqué a perdu le focus (désactivé, puis remplacé) : le motif refusé le reprend, sinon le titre.
  useEffect(() => {
    if (state.attempt === 0) return;
    (state.error && reason.current ? reason : heading).current?.focus();
  }, [state]);

  return (
    <section aria-labelledby="account-suspension" className={CARD}>
      <h2 id="account-suspension" ref={heading} tabIndex={-1} className={TITLE}>
        {t("suspensionTitle")}
      </h2>
      <Result retour={`/admin/comptes/${userId}`} state={state} />
      <form
        key={suspended ? "lift" : "suspend"}
        action={formAction}
        onSubmit={submitWithButton(formAction)}
        noValidate
        className="mt-3 flex flex-col items-start gap-3"
      >
        {suspended ? (
          <>
            <p className="text-ink-2">{t("liftBody")}</p>
            <button type="submit" disabled={pending} className={BUTTON_PRIMARY}>
              <RotateCcw aria-hidden="true" className="size-4" />
              {t("lift")}
            </button>
          </>
        ) : (
          <>
            <div className="w-full">
              <NoteField ref={reason} id="suspend-reason" name="reason" label={t("reason")} hint={t("reasonHint")} required maxLength={reasonMax} />
            </div>
            <button type="submit" disabled={pending} className={BUTTON_DANGER_OUTLINE}>
              <Ban aria-hidden="true" className="size-4" />
              {t("suspend")}
            </button>
          </>
        )}
      </form>
    </section>
  );
}

/** Fermeture en deux temps, comme la suppression de son propre compte (`DeleteAccount`). */
export function CloseForm({ userId, reasonMax }: { userId: string; reasonMax: number }) {
  const t = useTranslations("admin.forms");
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // Ne déplacer le focus qu'après « Annuler », jamais au premier affichage.
  const cancelled = useRef(false);

  useEffect(() => {
    if (!open && cancelled.current) trigger.current?.focus();
  }, [open]);

  return (
    <section aria-labelledby="account-closure" className={CARD}>
      <h2 id="account-closure" className={TITLE}>
        {t("closureTitle")}
      </h2>
      {open ? (
        <CloseConfirm
          userId={userId}
          reasonMax={reasonMax}
          onCancel={() => {
            cancelled.current = true;
            setOpen(false);
          }}
        />
      ) : (
        <button ref={trigger} type="button" onClick={() => setOpen(true)} className={`mt-3 ${BUTTON_DANGER_OUTLINE}`}>
          <Trash2 aria-hidden="true" className="size-4" />
          {t("closeOpen")}
        </button>
      )}
    </section>
  );
}

/** Montée à l'ouverture seulement : « Annuler » oublie la saisie et le dernier refus. */
function CloseConfirm({ userId, reasonMax, onCancel }: { userId: string; reasonMax: number; onCancel: () => void }) {
  const t = useTranslations("admin.forms");
  const action = useMemo(() => closeAction.bind(null, userId), [userId]);
  const [state, formAction, pending] = useActionState(action, INITIAL);
  const heading = useRef<HTMLHeadingElement>(null);

  // À l'ouverture, puis après un refus (le bouton désactivé a perdu le focus).
  useEffect(() => {
    heading.current?.focus();
  }, [state]);

  return (
    <div role="group" aria-labelledby="close-title" className="mt-3 rounded-lg border border-error p-4">
      <h3 id="close-title" ref={heading} tabIndex={-1} className="font-medium">
        {t("closeTitle")}
      </h3>
      <p className="mt-1 text-ink-2">{t("closeWarning")}</p>
      <Result retour={`/admin/comptes/${userId}`} state={state} />
      <form action={formAction} onSubmit={submitWithButton(formAction)} noValidate className="mt-3 flex flex-col gap-4">
        <NoteField id="close-reason" name="reason" label={t("reason")} hint={t("reasonHint")} required maxLength={reasonMax} />
        <TextField
          id="close-email"
          name="email"
          type="email"
          dir="ltr"
          label={t("closeEmail")}
          required
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={pending} className={BUTTON_DANGER}>
            <Trash2 aria-hidden="true" className="size-4" />
            {t("closeConfirm")}
          </button>
          <button type="button" onClick={onCancel} className={BUTTON_SECONDARY}>
            {t("cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}
