import type { ReactNode } from "react";

/**
 * Contenu de page : seule zone qui défile (rebond et barre de défilement entre la top bar et la TabBar,
 * voir `body:has(> main[data-scroll])` dans globals.css). Colonne centrée, 640 px max.
 * En dessous de 768 px, la zone s'arrête au-dessus de la barre d'onglets fixée en bas.
 */
export function PageMain({ children }: { children: ReactNode }) {
  return (
    <main
      id="contenu"
      data-scroll
      className="mb-[calc(var(--size-tabbar)+env(safe-area-inset-bottom))] min-h-0 w-full flex-1 overflow-y-auto overscroll-y-contain md:mb-0"
    >
      {/* 1 px de plus que la zone : iOS ne rebondit que sur un contenu qui défile. */}
      <div className="mx-auto min-h-[calc(100%+1px)] w-full max-w-content px-4 pt-6 pb-6 md:pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        {children}
      </div>
    </main>
  );
}
