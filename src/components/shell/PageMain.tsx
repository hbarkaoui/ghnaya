import type { ReactNode } from "react";
import { VisitorFooter } from "./VisitorFooter";

/**
 * Contenu de page : seule zone qui défile (rebond et barre de défilement entre la top bar et la TabBar ou le bas
 * de l'écran, voir `body:has(> main[data-scroll])` dans globals.css). Colonne centrée, 640 px max
 * (`width="wide"` : 1024 px, avec un repère de position pour un décor sur toute la largeur).
 * Pour un membre, en dessous de 768 px, la zone s'arrête au-dessus de la barre d'onglets fixée en bas
 * (`--tabbar-space`) ; pour un visiteur, elle finit par `VisitorFooter`.
 */
export function PageMain({ width = "content", children }: { width?: "content" | "wide"; children: ReactNode }) {
  return (
    <main id="contenu" data-scroll className="mb-(--tabbar-space) min-h-0 w-full flex-1 overflow-y-auto overscroll-y-contain">
      {/* 1 px de plus que la zone : iOS ne rebondit que sur un contenu qui défile. */}
      <div className={`flex min-h-[calc(100%+1px)] flex-col ${width === "wide" ? "relative isolate" : ""}`}>
        <div className={`mx-auto w-full flex-1 px-4 pt-6 pb-6 md:pb-[calc(env(safe-area-inset-bottom)+1.5rem)] ${width === "wide" ? "max-w-wide" : "max-w-content"}`}>
          {children}
        </div>
        <VisitorFooter />
      </div>
    </main>
  );
}
