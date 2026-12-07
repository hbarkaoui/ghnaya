"use client";

import { Search } from "lucide-react";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { pushRecent, readRecent, writeRecent } from "@/lib/search/recent";
import { searchHref } from "@/lib/search/searchParams";
import type { SearchField } from "@/lib/search/types";
import type { Dialect } from "@/types/catalog";

const DEBOUNCE_MS = 300;
/** Une requête laissée telle quelle ce temps-là compte comme une recherche faite. */
const REMEMBER_MS = 2000;

/**
 * Champ de recherche qui met à jour les résultats pendant la frappe (spec § 6.1) : 300 ms après la dernière
 * frappe, l'adresse est remplacée (?q=), sans entrée d'historique. Sans JavaScript, c'est le formulaire GET habituel.
 * La requête retenue (validée, ou laissée 2 s) rejoint les recherches récentes.
 */
export function LiveSearchField({
  defaultValue,
  dialect,
  field,
}: {
  defaultValue: string;
  dialect?: Dialect;
  field?: SearchField;
}) {
  const t = useTranslations("search");
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const [, startTransition] = useTransition();
  const [focused, setFocused] = useState(false);
  // Adresse changée ailleurs (exemple, récente, retour arrière) : le champ suit, sauf pendant la frappe.
  const [seen, setSeen] = useState(defaultValue);
  if (seen !== defaultValue) {
    setSeen(defaultValue);
    if (!focused) setValue(defaultValue);
  }
  const input = useRef<HTMLInputElement>(null);
  // Pas d'autoFocus : le champ ne prend le focus que pour reprendre le clavier ouvert par la barre de l'accueil.
  useEffect(() => {
    if ((document.activeElement as HTMLElement | null)?.dataset.keyboardHandoff !== undefined) input.current?.focus();
  }, []);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rememberTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Dernière requête mise dans l'adresse par ce champ : un autre changement de `?q=` vient d'ailleurs. */
  const pushed = useRef(defaultValue);

  /** Annule la mise à jour de l'adresse en attente : elle écraserait un choix fait ailleurs (pastille, récente). */
  function cancelPending() {
    clearTimeout(timer.current);
    clearTimeout(rememberTimer.current);
  }

  useEffect(() => cancelPending, []);

  // `?q=` changé ailleurs (pastille, récente, retour arrière) : la frappe en attente ne doit pas l'écraser.
  useEffect(() => {
    if (defaultValue !== pushed.current) {
      cancelPending();
      pushed.current = defaultValue;
    }
  }, [defaultValue]);

  function remember(q: string) {
    writeRecent(pushRecent(readRecent(), q));
  }

  function onChange(next: string) {
    setValue(next);
    clearTimeout(timer.current);
    clearTimeout(rememberTimer.current);
    timer.current = setTimeout(() => {
      pushed.current = next;
      startTransition(() => router.replace(searchHref({ q: next, dialect, field }), { scroll: false }));
    }, DEBOUNCE_MS);
    rememberTimer.current = setTimeout(() => remember(next), REMEMBER_MS);
  }

  return (
    <Form
      action="/recherche"
      role="search"
      onSubmit={() => {
        cancelPending();
        pushed.current = value;
        remember(value);
      }}
      className="flex h-14 items-stretch gap-1 rounded-md bg-card p-1 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus"
    >
      <label htmlFor="search-q" className="sr-only">
        {t("label")}
      </label>
      <Search aria-hidden="true" className="my-auto ms-3 size-5 shrink-0 text-ink-3" />
      <input
        id="search-q"
        onFocus={() => setFocused(true)}
        type="search"
        name="q"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          setFocused(false);
          cancelPending();
          remember(value);
        }}
        placeholder={t("placeholder")}
        // Vide, le champ garde le sens de la page : avec dir="auto", Chrome le passerait en LTR et l'indication
        // arabe se calerait à gauche, points de suspension en tête. Rempli, il suit le sens de la requête.
        dir={value ? "auto" : undefined}
        autoComplete="off"
        enterKeyHint="search"
        ref={input}
        className="min-w-0 flex-1 rounded-md bg-transparent px-3 text-lg text-ink placeholder:text-ink-3 focus-visible:outline-none"
      />
      {dialect ? <input type="hidden" name="dialecte" value={dialect} /> : null}
      {field ? <input type="hidden" name="champ" value={field} /> : null}
      {/* Bouton invisible : Entrée dans le champ suffit. Hors de l'ordre de tabulation, sinon le focus s'y perd (1 × 1 px). */}
      <button type="submit" tabIndex={-1} className="sr-only">
        {t("submit")}
      </button>
    </Form>
  );
}
