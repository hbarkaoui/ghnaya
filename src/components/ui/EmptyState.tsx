import Link from "next/link";
import type { ReactNode } from "react";

type Action = { label: string; href: string; icon?: ReactNode };

/**
 * État vide : une invitation (titre qui nomme l'espace, une phrase, une action), jamais une excuse.
 * `titleAs="h1"` quand l'état vide est toute la page (pages introuvables, page d'erreur).
 * `children` s'ajoute en dessous (boutons qui ne sont pas des liens, référence d'erreur) ;
 * `titleId` rend le titre focalisable par script (tabIndex -1), pour y amener le focus.
 */
export function EmptyState({
  title,
  body,
  action,
  secondary,
  glyph = "غ",
  titleAs: Title = "h2",
  titleId,
  children,
}: {
  title: string;
  body: string;
  action?: Action;
  secondary?: Action;
  /** Lettre ou mot en Reem Kufi, en dégradé (décoratif). */
  glyph?: string;
  titleAs?: "h1" | "h2";
  titleId?: string;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col items-center gap-3 rounded-xl bg-card px-6 py-8 text-center">
      <span aria-hidden="true" className="font-graphic text-6xl leading-[1.3] text-gradient">
        {glyph}
      </span>
      <Title id={titleId} tabIndex={titleId ? -1 : undefined} className="text-lg font-medium text-balance">
        {title}
      </Title>
      <p className="max-w-sm text-ink-2 text-pretty">{body}</p>
      {action || secondary ? (
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {action ? (
            <Link
              href={action.href}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 font-medium text-accent-ink hover:bg-accent-hover"
            >
              {action.icon}
              {action.label}
            </Link>
          ) : null}
          {secondary ? (
            <Link
              href={secondary.href}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-5 font-medium text-ink hover:bg-well"
            >
              {secondary.icon}
              {secondary.label}
            </Link>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
