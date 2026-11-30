import "server-only";
import { hitRateLimit } from "@/lib/ratelimit/fixedWindow";

/**
 * 240 recherches par minute et par clé. La recherche en direct (plan 6) lance un rendu à chaque pause de
 * 300 ms de la frappe : une recherche tapée en compte 3 à 6, contre une seule avec l'ancienne validation
 * explicite. 4 × l'ancien budget de 60 garde la même marge pour une personne qui tape, et reste borné
 * (4 rendus par seconde au plus) pour un script.
 */
export const SEARCH_RATE_LIMIT = { limit: 240, windowSeconds: 60 } as const;

/** Qui cherche : l'identifiant d'une personne connectée, sinon l'adresse IP d'un visiteur. */
export type Searcher = { userId: string | null; ip: string };

/**
 * Une personne connectée est comptée par son identifiant : un club réuni sur le même Wi-Fi partage une
 * seule IP (NAT), et ses membres ne doivent pas s'épuiser le budget l'un l'autre. Un visiteur est compté par IP.
 */
export function searchRateLimitKey({ userId, ip }: Searcher): string {
  return userId ? `search:user:${userId}` : `search:ip:${ip}`;
}

/** Compte une recherche de plus ; `false` au-delà de la limite de la fenêtre. */
export async function allowSearch(
  searcher: Searcher,
  { limit, windowSeconds }: { limit: number; windowSeconds: number } = SEARCH_RATE_LIMIT,
): Promise<boolean> {
  const { allowed } = await hitRateLimit(searchRateLimitKey(searcher), limit, windowSeconds);
  return allowed;
}
