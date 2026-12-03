/**
 * Adresse publique du site (`BETTER_AUTH_URL`), base des adresses absolues des métadonnées. Absente ou mal formée
 * (l'image Docker se construit sans elle) : `undefined`, jamais d'erreur.
 */
export function siteUrl(raw: string | undefined): URL | undefined {
  return raw && /^https?:\/\//i.test(raw) && URL.canParse(raw) ? new URL(raw) : undefined;
}
