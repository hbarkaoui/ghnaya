"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { isTabBarHidden } from "./TabBar";

const KEY = "ghnaya.cameFromApp";

let cameFromApp: boolean | undefined;

/**
 * Vrai quand une page de l'app (ni lecteur ni connexion) a été affichée dans ce document : « retour » depuis le
 * lecteur y ramène alors. Faux quand le lecteur est la page d'entrée (lien direct, retour de connexion) :
 * l'historique mènerait hors de l'app ou à la connexion, quelle que soit sa longueur.
 */
export const hasAppHistory = () => cameFromApp === true;

/** Un rechargement (ou un onglet restauré par le téléphone) garde l'historique du document précédent. */
function restored(): boolean {
  const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  if (!entry || entry.type === "navigate") return false;
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false; // Stockage bloqué : comme une page d'entrée.
  }
}

/** Suit les pages affichées, pour `hasAppHistory`. Posé une fois, dans la mise en page racine. */
export function AppHistory() {
  const pathname = usePathname();

  useEffect(() => {
    cameFromApp = (cameFromApp ?? restored()) || !isTabBarHidden(pathname);
    try {
      sessionStorage.setItem(KEY, cameFromApp ? "1" : "0");
    } catch {
      // Stockage bloqué : seul un rechargement du lecteur y perd.
    }
  }, [pathname]);

  return null;
}
