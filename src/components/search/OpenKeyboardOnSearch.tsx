"use client";

import { useEffect } from "react";

/**
 * iOS n'ouvre le clavier que pour un focus donné pendant le geste : l'autofocus de /recherche, après navigation,
 * ne suffit pas (champ focalisé, clavier fermé). Un tap sur un lien vers /recherche sans requête focalise donc
 * un champ temporaire dans le geste ; le clavier reste ouvert et le champ de la page le reprend.
 */
export function OpenKeyboardOnSearch() {
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const a = (e.target as Element).closest("a");
      if (!a) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname !== "/recherche" || url.searchParams.get("q")) return;
      const tmp = document.createElement("input");
      tmp.setAttribute("aria-hidden", "true");
      tmp.style.cssText = "position:fixed;top:0;opacity:0;pointer-events:none";
      document.body.appendChild(tmp);
      tmp.focus();
      // Retiré quand le champ de la page prend le focus, sinon au bout de 5 s (page lente à s'afficher).
      const done = () => {
        tmp.remove();
        document.removeEventListener("focusin", onFocusIn);
      };
      const onFocusIn = (ev: FocusEvent) => ev.target !== tmp && done();
      document.addEventListener("focusin", onFocusIn);
      setTimeout(done, 5000);
    }
    // En capture : Link de Next fait preventDefault pendant la bulle, et le focus doit rester dans le geste.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
