/** Hôtes acceptés pour une écriture des scripts de revue (`hostname` d'une URL garde les crochets d'IPv6). */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const SCHEMES = new Set(["postgres:", "postgresql:"]);
/**
 * Paramètres que pg-connection-string copie dans la configuration de connexion et qui priment sur l'hôte de l'URL
 * (`?host=` remplace l'hôte ; `hostaddr` est refusé aussi, par prudence). Comparés sans tenir compte de la casse.
 */
const HOST_PARAMS = new Set(["host", "hostaddr"]);

/**
 * Vrai seulement si la connexion de `pg` partirait vers une base locale. L'hôte est lu par `new URL`, pas cherché
 * dans la chaîne (« …@prod.example.com/db?x=@localhost/ » est refusé) ; le schéma doit être postgres: ou postgresql:
 * (pas socket:, ni un chemin de socket Unix) ; et aucun paramètre ne doit remplacer l'hôte (« ?host=prod… »).
 */
export function isLocalDatabaseUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (!SCHEMES.has(parsed.protocol.toLowerCase())) return false;
  for (const key of parsed.searchParams.keys()) {
    if (HOST_PARAMS.has(key.toLowerCase())) return false;
  }
  return LOCAL_HOSTS.has(parsed.hostname.toLowerCase());
}
