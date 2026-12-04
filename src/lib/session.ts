import "server-only";
import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import { cache } from "react";
import { getAuth } from "@/lib/auth/auth";
import { toCurrentUser, type CurrentUser } from "@/lib/auth/types";
import { membershipsOf } from "@/lib/clubs/queries";

/** Session Better Auth de la requête, lue une fois (`cache`) pour tout ce qui suit. */
const readSession = cache(async () => {
  const requestHeaders = await headers();
  // Sans cookie de session, inutile de démarrer Better Auth ni d'interroger la base : un visiteur coûte
  // zéro requête, et les pages publiques restent servies sans secret (job docker de la CI).
  if (!getSessionCookie(requestHeaders)) return null;
  return getAuth().api.getSession({ headers: requestHeaders });
});

/**
 * Utilisateur courant (plan 2) : la session Better Auth, et ses clubs lus en base. Une fois par requête
 * (`cache`), même si la mise en page, la page et ses composants l'appellent chacun.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await readSession();
  if (!session) return null;
  return toCurrentUser(session.user, await membershipsOf(session.user.id));
});

/** Ouverture de la session, que sa prolongation à l'usage ne change pas (connexion récente, `/admin`). */
export async function sessionStartedAt(): Promise<Date | null> {
  return (await readSession())?.session.createdAt ?? null;
}
