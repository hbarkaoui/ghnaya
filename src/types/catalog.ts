/**
 * Types du catalogue, alignés sur le plan 1 (SongDetail, ArtistRef…), pour que les écrans
 * construits sur les données fictives se branchent ensuite sans changement sur la vraie base.
 */
export const DIALECTS = ["tn", "eg", "lev", "gulf", "maghreb_other", "msa", "other"] as const;
export type Dialect = (typeof DIALECTS)[number];
export const isDialect = (value: string | undefined): value is Dialect => DIALECTS.includes(value as Dialect);
/** Listes de valeurs partagées avec les enums du schéma (`src/lib/db/schema.ts`). */
export const SONG_SOURCES = ["lrclib", "public_domain", "contribution"] as const;
export type SongSource = (typeof SONG_SOURCES)[number];

export interface ArtistRef {
  id: string;
  nameAr: string | null;
  nameLatin: string | null;
  role: "main" | "feat";
}

export const TRANSLIT_STATUSES = ["none", "generating", "auto", "reviewed"] as const;
export type TranslitStatus = (typeof TRANSLIT_STATUSES)[number];
export type LyricsMode = "ar" | "both" | "latin";

export interface Song {
  id: string;
  titleAr: string | null;
  titleLatin: string | null;
  lyrics: string;
  /** Translittération alignée ligne à ligne sur `lyrics` (spec §7). */
  lyricsTranslit: string | null;
  translitStatus: TranslitStatus;
  dialect: Dialect;
  source: SongSource;
  artists: ArtistRef[];
}

export interface PlaylistItem {
  position: number;
  songId: string;
  /** Note de l'animateur pour la séance (« tonalité Ré », « seulement le 1er couplet »). */
  note: string | null;
}

export interface Playlist {
  id: string;
  name: string;
  /** Club propriétaire ; `null` pour une playlist personnelle. */
  club: { slug: string; name: string } | null;
  /** Propriétaire d'une playlist personnelle (`owner_user_id`) ; `null` pour une playlist de club. */
  ownerId: string | null;
  items: PlaylistItem[];
  /** Dernière modification (ISO 8601) : sert à trier « Vos séances ». */
  updatedAt: string;
  /** Date de séance (ISO 8601), playlists de club seulement ; `null` sans date. */
  sessionAt: string | null;
  /** Nom de la personne qui l'a créée (« préparée par »), `null` si le compte a été supprimé. */
  createdByName: string | null;
  /** La playlist « Favoris » du compte (spec 2026-12-05 § 2) : ni renommée ni supprimée. */
  isFavorites: boolean;
}

/** Ce dont le lecteur de séance a besoin pour une position de la playlist. */
export interface ReaderEntry {
  position: number;
  note: string | null;
  song: Pick<Song, "id" | "titleAr" | "titleLatin" | "lyrics" | "lyricsTranslit" | "translitStatus" | "artists">;
}
