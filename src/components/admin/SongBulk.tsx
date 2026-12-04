"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AdminFormState } from "@/app/actions/admin";
import { bulkSongsAction } from "@/app/actions/adminSongs";
import { Checkbox } from "@/components/form/Checkbox";
import { Select } from "@/components/form/Select";
import { NoteField } from "@/components/moderation/NoteField";
import { submitWithButton } from "@/components/moderation/ReviewForm";
import { useActionGuard } from "@/components/system/useActionGuard";
import { BUTTON_DANGER, BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui/styles";
import { DIALECTS } from "@/types/catalog";
import { Result } from "./AccountForms";

const INITIAL: AdminFormState = { error: null, done: null, reauth: false, attempt: 0 };
const ACTIONS = ["dialect", "remove", "restore"] as const;
/** Les cases des lignes du tableau. */
const BOXES = 'input[name="id"]';

/**
 * Actions en lot (spec 2026-12-04 § 5.4) : un formulaire autour de la liste (`children`, rendue par le serveur, avec
 * ses cases `name="id"`), puis le panneau. Rien ne part sans confirmation. Envoi à la main : un refus garde les cases
 * et la saisie ; une réussite vide la sélection. `rows` nul : il ne reste que le résultat.
 */
export function SongBulk({ rows, reasonMax, children }: { rows: number; reasonMax: number; children: ReactNode }) {
  const t = useTranslations("admin.songs.bulk");
  const tDialects = useTranslations("dialects");
  const { guardState } = useActionGuard();
  const guarded = useMemo(() => guardState(bulkSongsAction), [guardState]);
  const [state, formAction, pending] = useActionState(guarded, INITIAL);
  const [count, setCount] = useState(0);
  const [action, setAction] = useState<(typeof ACTIONS)[number] | "">("");
  // La confirmation vaut pour l'essai en cours : tout résultat la referme.
  const [askedAt, setAskedAt] = useState<number | null>(null);
  const confirming = askedAt === state.attempt;
  const form = useRef<HTMLFormElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const reason = useRef<HTMLTextAreaElement>(null);
  const confirmTitle = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // Ne rendre le focus à « Continuer » qu'après « Annuler ».
  const cancelled = useRef(false);
  // `disabled={pending}` arrive trop tard pour un second envoi dans le même tour.
  const sending = useRef(false);
  const submit = submitWithButton(formAction);
  const numbers = { count, n: String(count) };

  useEffect(() => {
    if (state.attempt === 0) return;
    if (!state.error) form.current?.reset();
    // Le bouton cliqué a disparu : le motif refusé reprend le focus, sinon le résultat.
    (state.error && reason.current ? reason : result).current?.focus();
  }, [state]);

  // Sur `pending` et non `state` : après un échec réseau, l'état reste le même.
  useEffect(() => {
    if (!pending) sending.current = false;
  }, [pending]);

  useEffect(() => {
    if (confirming) confirmTitle.current?.focus();
    else if (cancelled.current) trigger.current?.focus();
    cancelled.current = false;
  }, [confirming]);

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        if (!confirming || sending.current) return event.preventDefault();
        sending.current = true;
        submit(event);
      }}
      // « Entrée » sur une case cliquerait « Confirmer » : un bouton désactivé placé avant lui ne l'empêche pas (Chrome).
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
      }}
      // Tout changement referme la confirmation : elle porte sur ce qui était coché.
      onChange={() => {
        setCount(form.current?.querySelectorAll(`${BOXES}:checked`).length ?? 0);
        setAskedAt(null);
      }}
      onReset={() => {
        setCount(0);
        setAction("");
      }}
    >
      {children}
      <div className={rows > 0 ? "mt-3 rounded-lg bg-card p-4" : undefined}>
        {rows > 0 ? (
          <div className="flex flex-col items-start gap-3">
            <h2 className="text-lg font-medium">{t("title")}</h2>
            <Checkbox
              label={t("selectAll")}
              checked={count === rows}
              onChange={(event) => {
                // Avant le `onChange` du formulaire, qui recompte.
                form.current?.querySelectorAll<HTMLInputElement>(BOXES).forEach((box) => {
                  box.checked = event.target.checked;
                });
              }}
            />
            <p className="text-ink-2">{t("selected", numbers)}</p>
            <Select
              className="w-full md:max-w-sm"
              label={t("action")}
              name="bulk"
              value={action}
              onChange={(event) => setAction(ACTIONS.find((value) => value === event.target.value) ?? "")}
              placeholder={t("choose")}
              options={ACTIONS.map((value) => ({ value, label: t(`actions.${value}`) }))}
            />
            {action === "dialect" ? (
              <Select
                className="w-full md:max-w-sm"
                label={t("dialect")}
                name="dialect"
                placeholder={t("chooseDialect")}
                options={DIALECTS.map((dialect) => ({ value: dialect, label: tDialects(dialect) }))}
              />
            ) : null}
            {action === "remove" ? (
              <div className="w-full">
                <NoteField ref={reason} id="bulk-reason" name="reason" label={t("reason")} hint={t("reasonHint")} required maxLength={reasonMax} />
              </div>
            ) : null}
          </div>
        ) : null}
        <div ref={result} tabIndex={-1}>
          <Result retour="/admin/chansons" state={state} />
        </div>
        {rows === 0 ? null : confirming && action && count > 0 ? (
          <div role="group" aria-labelledby="bulk-confirm" className="mt-3 rounded-lg border border-line p-4">
            <h3 id="bulk-confirm" ref={confirmTitle} tabIndex={-1} className="font-medium">
              {t(`confirm.${action}`, numbers)}
            </h3>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="submit" disabled={pending} className={action === "remove" ? BUTTON_DANGER : BUTTON_PRIMARY}>
                {t("confirmAction")}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  cancelled.current = true;
                  setAskedAt(null);
                }}
                className={BUTTON_SECONDARY}
              >
                {t("cancel")}
              </button>
            </div>
          </div>
        ) : (
          <button
            ref={trigger}
            type="button"
            disabled={pending || count === 0 || !action}
            onClick={() => setAskedAt(state.attempt)}
            className={`mt-3 ${BUTTON_PRIMARY}`}
          >
            {t("continue")}
          </button>
        )}
      </div>
    </form>
  );
}
