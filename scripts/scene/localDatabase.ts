/** Hôtes acceptés pour une écriture des scripts de revue (`hostname` d'une URL garde les crochets d'IPv6). */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Vrai seulement si l'hôte de l'URL de base de données est local. L'hôte est lu par `new URL`, pas cherché
 * dans la chaîne : « …@prod.example.com/db?x=@localhost/ » est refusé.
 */
export function isLocalDatabaseUrl(url: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}
