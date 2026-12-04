import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";

/**
 * En-tête des pages de second niveau : il colle sous la coque (variables de globals.css) : barre d'onglets du haut
 * à partir de 768 px ou en-tête du visiteur, qui prennent déjà en compte la zone de sécurité de l'écran.
 */
export const SUB_HEADER_CLASS =
  "sticky top-(--sub-header-top) z-30 border-b border-line-subtle bg-page pt-(--sub-header-inset)";

/**
 * En-tête des pages de premier niveau, pour un membre : le logo (lien vers l'accueil), et `children` en bout de ligne
 * (avatar). Sans `next-intl/server` : `PageHeader` l'utilise côté serveur, et la page
 * d'erreur (composant client) aussi.
 * Masqué à partir de 768 px : la barre d'onglets du haut porte alors le logo.
 */
export function RootHeaderBar({ homeLabel, children }: { homeLabel: string; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line-subtle bg-page pt-[env(safe-area-inset-top)] md:hidden">
      <div className="mx-auto flex h-14 max-w-content items-center justify-between px-4">
        <Link href="/" aria-label={homeLabel} className="inline-flex min-h-11 items-center rounded-md">
          <Logo />
        </Link>
        {children}
      </div>
    </header>
  );
}
