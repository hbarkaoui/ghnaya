"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Lien vers /recherche. iOS n'ouvre le clavier que pour un focus donné pendant le geste : l'autofocus de la page
 * suivante ne suffit pas. On focalise donc un champ temporaire dans le geste ; le clavier reste ouvert
 * et le champ de /recherche le reprend.
 */
export function SearchLink({ className, children }: { className: string; children: ReactNode }) {
  return (
    <Link
      href="/recherche"
      className={className}
      onClick={() => {
        const tmp = document.createElement("input");
        tmp.setAttribute("aria-hidden", "true");
        tmp.style.cssText = "position:fixed;top:0;opacity:0;pointer-events:none";
        document.body.appendChild(tmp);
        tmp.focus();
        setTimeout(() => tmp.remove(), 1000);
      }}
    >
      {children}
    </Link>
  );
}
