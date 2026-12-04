import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/gate";
import { canAdminister } from "@/lib/auth/permissions";
import type { CurrentUser } from "@/lib/auth/types";

/**
 * Accès à l'administration (spec 2026-12-04 § 3) : un visiteur passe par la connexion (`retour`), un compte
 * qui n'est pas admin voit une page introuvable. À appeler dans chaque page et chaque action serveur de
 * `/admin`, jamais dans une mise en page.
 */
export async function requireAdmin(retour: string): Promise<CurrentUser> {
  const user = await requireUser(retour);
  if (!canAdminister(user)) notFound();
  return user;
}
