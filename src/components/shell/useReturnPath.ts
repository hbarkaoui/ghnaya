"use client";
import { usePathname, useSearchParams } from "next/navigation";

/** Page où revenir après la connexion : la page courante, requête comprise ; l'accueil sans ses paramètres. */
export function useReturnPath(): string {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  if (pathname === "/") return "/";
  return query ? `${pathname}?${query}` : pathname;
}
