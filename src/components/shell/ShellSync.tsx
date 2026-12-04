"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useShell } from "./ShellContext";
import type { ShellKind } from "./shellKind";

/** Dernier rafraîchissement demandé ; oublié dès que la page et la coque sont d'accord. */
let requested: string | null = null;

/**
 * La mise en page racine survit aux navigations dans la page : si la session a changé ailleurs (autre onglet,
 * expiration), sa coque est périmée alors que la page, elle, vient d'être rendue avec la bonne session (`kind`).
 * On redemande alors toute la route. Une seule fois par page et par désaccord : jamais de boucle, même si le
 * serveur répondait toujours la même chose ou si ce composant était remonté.
 */
export function ShellSync({ kind }: { kind: ShellKind }) {
  const shell = useShell();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (kind === shell) {
      requested = null;
      return;
    }
    const key = `${kind} ${pathname}`;
    if (requested === key) return;
    requested = key;
    router.refresh();
  }, [kind, shell, pathname, router]);

  return null;
}
