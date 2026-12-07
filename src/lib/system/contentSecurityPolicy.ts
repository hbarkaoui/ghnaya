// Politique de sécurité du contenu, une par requête : seuls les scripts porteurs du nonce s'exécutent, et ceux
// qu'ils chargent ('strict-dynamic'). Next lit le nonce dans l'en-tête de la requête et le pose sur ses balises.
export function contentSecurityPolicy(nonce: string, isDev: boolean): string {
  return [
    "default-src 'self'",
    // React n'utilise eval qu'en développement (piles d'erreurs du serveur).
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Les attributs style="…" de React ne peuvent pas porter de nonce.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    // Lecteur de la fiche chanson, chargé seulement après l'accord.
    "frame-src https://www.youtube-nocookie.com",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
