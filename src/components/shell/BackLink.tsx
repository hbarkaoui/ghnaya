"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Retour qui revient à la page précédente quand c'est une page de l'app (la recherche garde sa requête), sinon à
 * `fallbackHref` (lien ouvert directement ou depuis un autre site). Un clic avec Cmd ou Ctrl ouvre toujours
 * `fallbackHref` dans un nouvel onglet : `onNavigate` ne concerne que la navigation dans la page.
 * Sans `children`, c'est le chevron des en-têtes.
 */
export function BackLink({
  fallbackHref,
  label,
  className,
  children,
}: {
  fallbackHref: string;
  label?: string;
  className: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  return (
    <Link
      href={fallbackHref}
      aria-label={label}
      className={className}
      onNavigate={(e) => {
        // `canGoBack` ne compte que les pages de ce site ; `history.length` sert aux navigateurs sans cette API.
        if (window.navigation?.canGoBack ?? window.history.length > 1) {
          e.preventDefault();
          router.back();
        }
      }}
    >
      {children ?? <ChevronLeft aria-hidden="true" className="size-6 rtl:-scale-x-100" />}
    </Link>
  );
}
