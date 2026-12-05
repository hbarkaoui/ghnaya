import type { ReactNode } from "react";
import { POSTER_VARS } from "@/components/landing/poster";
import { SPLIT_COLUMN, WIDE_COLUMN } from "@/components/ui/styles";
import { VisitorFooter } from "./VisitorFooter";

/**
 * Contenu de page : seule zone qui défile (rebond et barre de défilement entre la top bar et la TabBar ou le bas
 * de l'écran, voir `body:has(> main[data-scroll])` dans globals.css). Colonne centrée, 640 px max
 * (`width="wide"` : pages en grilles, 1280 px max à partir de 768 px ;
 * `width="split"` : pages en deux colonnes, 1280 px max à partir de 1024 px ;
 * `width="poster"` : l'affiche de l'accueil visiteur, sans colonne ni marges, aux couleurs de l'affiche,
 * `[data-poster]` dans globals.css).
 * Pour un membre, en dessous de 768 px, la zone s'arrête au-dessus de la barre d'onglets fixée en bas
 * (`--tabbar-space`) ; pour un visiteur, elle finit par `VisitorFooter`.
 */
const COLUMN = { content: "max-w-content", wide: WIDE_COLUMN, split: SPLIT_COLUMN };

export function PageMain({ width = "content", children }: { width?: "content" | "wide" | "split" | "poster"; children: ReactNode }) {
  const poster = width === "poster";
  return (
    <main
      id="contenu"
      data-scroll
      data-poster={poster ? "" : undefined}
      style={poster ? POSTER_VARS : undefined}
      className={`mb-(--tabbar-space) min-h-0 w-full flex-1 overflow-y-auto overscroll-y-contain ${poster ? "bg-page text-ink" : ""}`}
    >
      {/* 1 px de plus que la zone : iOS ne rebondit que sur un contenu qui défile. */}
      <div className="flex min-h-[calc(100%+1px)] flex-col">
        {width === "poster" ? (
          <div className="w-full flex-1">{children}</div>
        ) : (
          <div className={`mx-auto w-full ${COLUMN[width]} flex-1 px-4 pt-6 pb-6 md:pb-[calc(env(safe-area-inset-bottom)+1.5rem)]`}>
            {children}
          </div>
        )}
        <VisitorFooter />
      </div>
    </main>
  );
}
