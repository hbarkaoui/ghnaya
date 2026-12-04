"use client";

import { useTranslations } from "next-intl";

/**
 * Lien d'évitement (WCAG 2.4.1) : la navigation précède le contenu dans le DOM ; au clavier, le premier
 * Tab le fait apparaître et Entrée saute au <main id="contenu"> de PageMain. Il n'existe qu'avec la barre
 * d'onglets ou l'en-tête du visiteur.
 */
export function SkipLink() {
  const t = useTranslations("a11y");
  return (
    <a
      href="#contenu"
      className="sr-only z-(--z-toast) rounded-md bg-card px-4 font-medium text-link shadow-md focus:not-sr-only focus:fixed focus:start-4 focus:top-[calc(env(safe-area-inset-top)+0.5rem)] focus:inline-flex focus:min-h-11 focus:items-center"
    >
      {t("skipToContent")}
    </a>
  );
}
