/** Connexion récente (spec 2026-12-04 § 4.3) : les actions sensibles exigent une session ouverte depuis moins d'une heure. */
export const RECENT_SIGN_IN_MS = 60 * 60 * 1000;

export const isRecentSignIn = (startedAt: Date | null, now: Date = new Date()): boolean =>
  startedAt !== null && now.getTime() - new Date(startedAt).getTime() < RECENT_SIGN_IN_MS;
