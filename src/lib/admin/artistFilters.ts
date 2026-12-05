// Recherche et page de la liste des artistes, gardées dans l'adresse (spec 2026-12-04 § 3). Sans accès à la base.
import { first, parsePage } from "./userFilters";

export interface AdminArtistFilters {
  q: string;
  page: number;
}

/** Paramètres `q` et `page` ; le reste est ignoré. */
export function parseArtistFilters(raw: Record<string, string | string[] | undefined>): AdminArtistFilters {
  // PostgreSQL refuse l'octet nul.
  return { q: (first(raw.q) ?? "").replaceAll("\u0000", "").trim(), page: parsePage(raw.page) };
}

export function adminArtistsHref({ q, page }: AdminArtistFilters): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `/admin/artistes?${params}` : "/admin/artistes";
}
