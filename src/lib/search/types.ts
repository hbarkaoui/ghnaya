// Plan 1, tâche 7 : types de la recherche. Dialect et ArtistRef viennent de @/types/catalog
// (le plan 1 les importera de son schéma Drizzle, avec les mêmes valeurs).
import type { ArtistRef, Dialect } from "@/types/catalog";

export type { ArtistRef, Dialect };

export const PAGE_SIZE = 20;

/** Valeurs de `?champ=`. */
export const SEARCH_FIELDS = ["titre", "artiste", "paroles"] as const;
export type SearchField = (typeof SEARCH_FIELDS)[number];

export interface SongHit {
  id: string;
  titleAr: string | null;
  titleLatin: string | null;
  dialect: Dialect;
  artists: ArtistRef[];
  /** Ligne de paroles qui correspond à la requête, ou `null` si la correspondance vient du titre ou des artistes. */
  snippet: string | null;
}

export interface SearchOptions {
  artistId?: string;
  dialect?: Dialect;
  page?: number;
  /** Ne chercher que là (partout par défaut). « artiste » liste des artistes : `searchArtists`. */
  field?: Exclude<SearchField, "artiste">;
  /** Langue d'interface : le meilleur résultat d'abord, puis les autres par ordre alphabétique de titre. */
  sortLocale?: string;
  /** Chercher aussi dans les paroles (vrai par défaut). « Existe peut-être déjà » ne compare que les titres et les artistes. */
  inLyrics?: boolean;
}

export interface SearchResult {
  items: SongHit[];
  /** Nombre total de résultats ; vaut 0 au-delà de la dernière page. */
  total: number;
  page: number;
  tooShort: boolean;
}

export interface ArtistHit {
  id: string;
  nameAr: string | null;
  nameLatin: string | null;
  /** Chansons publiées ; un artiste qui n'en a aucune n'apparaît pas. */
  songCount: number;
}
