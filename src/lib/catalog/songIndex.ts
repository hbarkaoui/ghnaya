// Colonnes dérivées d'une chanson déjà en base (recherche, clé de dédoublonnage), partagées par `reindex:search`
// et les écritures d'artistes du dashboard. Calcule seulement : l'appelant écrit. Sans `server-only`.
import { sql } from "drizzle-orm";
import type { Executor } from "@/lib/db/client";
import { songSearchColumns, type ArtistNames } from "./searchColumns";
import { songDedupeKey } from "./songs";

export interface SongIndexRow extends Record<string, unknown> {
  id: string;
  title_ar: string | null;
  title_latin: string | null;
  lyrics: string;
  source: string;
  dedupe_key: string;
  /** Dans l'ordre du générique : le premier est l'artiste principal. */
  artists: Array<ArtistNames & { identityKey: string }>;
}

/** Colonnes d'une `SongIndexRow`, lues depuis `songs s`. */
export const SONG_INDEX_COLUMNS = sql.raw(`s.id, s.title_ar, s.title_latin, s.lyrics, s.source, s.dedupe_key,
  COALESCE((
    SELECT json_agg(json_build_object('nameAr', a.name_ar, 'nameLatin', a.name_latin, 'aliases', a.aliases,
      'identityKey', a.identity_key) ORDER BY sa.position)
    FROM song_artists sa JOIN artists a ON a.id = sa.artist_id WHERE sa.song_id = s.id
  ), '[]'::json) AS artists`);

/**
 * Colonnes de recherche et, avec `dedupe`, clé de dédoublonnage à jour. Hors contributions, une clé déjà prise par
 * une autre chanson de la même source n'est pas reprise : `dedupeKey` reste l'ancienne et `conflict` la décrit.
 */
export async function computeSongIndex(db: Executor, song: SongIndexRow, options: { dedupe: boolean }) {
  const columns = songSearchColumns({
    titleAr: song.title_ar,
    titleLatin: song.title_latin,
    lyrics: song.lyrics,
    artists: song.artists,
  });
  const title = song.title_ar ?? song.title_latin;
  const wanted = options.dedupe && song.artists[0] && title ? songDedupeKey(song.artists[0].identityKey, title) : song.dedupe_key;
  if (wanted !== song.dedupe_key && song.source !== "contribution") {
    const taken = await db.execute<{ id: string }>(sql`
      SELECT id FROM songs WHERE source = ${song.source}::song_source AND dedupe_key = ${wanted} AND id <> ${song.id}`);
    if (taken.rows.length > 0) {
      return { columns, dedupeKey: song.dedupe_key, conflict: { wanted, takenBy: taken.rows[0].id } };
    }
  }
  return { columns, dedupeKey: wanted, conflict: null };
}
