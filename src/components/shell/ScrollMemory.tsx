"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

const scroller = () => document.querySelector<HTMLElement>("main[data-scroll]");
const currentUrl = () => location.pathname + location.search;

/**
 * Le navigateur ne retient la position que de la page ; ici c'est `PageMain` qui défile. On note donc sa
 * position par adresse, et on la rend au retour ou à l'avance (popstate).
 * shortcut: la position est par adresse, en mémoire (perdue au rechargement) ; par entrée d'historique si besoin.
 */
export function ScrollMemory() {
  const pathname = usePathname();
  const positions = useRef(new Map<string, number>());
  const returning = useRef(false);

  useEffect(() => {
    // `scroll` ne remonte pas : écoute en capture.
    const onScroll = (e: Event) => {
      if (e.target === scroller()) positions.current.set(currentUrl(), (e.target as HTMLElement).scrollTop);
    };
    const onPopState = () => {
      returning.current = true;
    };
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  // Dès l'affichage, pas après : sinon l'effet d'une page quittée aussitôt consommerait le retour.
  useLayoutEffect(() => {
    if (!returning.current) return;
    returning.current = false;
    const top = positions.current.get(currentUrl());
    if (!top) return;
    // Le contenu peut arriver après l'écran d'attente : on réessaie tant qu'il est trop court, 2 s au plus.
    const deadline = performance.now() + 2000;
    let frame = requestAnimationFrame(function restore() {
      const main = scroller();
      if (main && main.scrollHeight - main.clientHeight >= top) main.scrollTop = top;
      else if (performance.now() < deadline) frame = requestAnimationFrame(restore);
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  return null;
}
