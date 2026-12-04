// Lectures de `/admin/chansons` (spec 2026-12-04 § 5.1). Chansons retirées comprises : l'appelant vérifie le droit
// (`requireAdmin`) avant.
import "server-only";
import { eq, sql, type SQL } from "drizzle-orm";
import { ARTISTS_OF } from "@/lib/catalog/queries";
import type { Db, Executor } from "@/lib/db/client";
import { artists } from "@/lib/db/schema";
import { isUuid } from "@/lib/db/uuid";
import { MIN_SIGNIFICANT, prepareQuery, WORD_SIMILARITY_THRESHOLD } from "@/lib/search/query";
import { searchClauses } from "@/lib/search/searchSongs";
import type { ArtistRef, Dialect, Song, SongSource, TranslitStatus } from "@/types/catalog";
import { ADMIN_PAGE_SIZE } from "./events";
import type { AdminSongFilters } from "./songFilters";

export interface AdminSongRow {
  id: string;
  titleAr: string | null;
  titleLatin: string | null;
  artists: ArtistRef[];
  dialect: Dialect;
  source: SongSource;
  status: "published" | "removed";
}

type RawRow = {
  id: string;
  title_ar: string | null;
  title_latin: string | null;
  artists: ArtistRef[];
  dialect: Dialect;
  source: SongSource;
  status: "published" | "removed";
  total: string;
};

/**
 * Une page de chansons : avec une recherche (titres et artistes, jamais les paroles), les plus proches d'abord ;
 * sans recherche, les dernières mises à jour d'abord. Au-delà de la dernière page, la liste est vide et le total vaut 0.
 */
export async function listAdminSongs(
  db: Db,
  { q, state, dialect, source, artistId, page }: AdminSongFilters,
): Promise<{
  items: AdminSongRow[];
  total: number;
  lastPage: number;
  tooShort: boolean; // q non vide de moins de MIN_SIGNIFICANT caractères significatifs
  artist: { id: string; nameAr: string | null; nameLatin: string | null } | null; // l'artiste filtré, s'il existe
}> {
  const [artist = null] = artistId
    ? await db
        .select({ id: artists.id, nameAr: artists.nameAr, nameLatin: artists.nameLatin })
        .from(artists)
        .where(eq(artists.id, artistId))
    : [];
  const prepared = q ? prepareQuery(q) : null;
  if (prepared && prepared.significant < MIN_SIGNIFICANT) {
    return { items: [], total: 0, lastPage: 1, tooShort: true, artist };
  }

  const search = prepared ? searchClauses(prepared, false) : null;
  const filters: SQL[] = [sql`true`];
  if (search) filters.push(search.where);
  if (state) filters.push(sql`s.status = ${state}`);
  if (dialect) filters.push(sql`s.dialect = ${dialect}`);
  if (source) filters.push(sql`s.source = ${source}`);
  if (artistId) {
    filters.push(sql`EXISTS (SELECT 1 FROM song_artists f WHERE f.song_id = s.id AND f.artist_id = ${artistId})`);
  }
  const order = sql.raw(search ? "score DESC, COALESCE(title_latin, title_ar), id" : "updated_at DESC, id");

  const rows = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(WORD_SIMILARITY_THRESHOLD)}, true)`,
    );
    const res = await tx.execute<RawRow>(sql`
      WITH page AS (
        SELECT s.id, s.title_ar, s.title_latin, s.dialect, s.source, s.status, s.updated_at,
          ${search?.score ?? sql`0`} AS score,
          count(*) OVER () AS total
        FROM songs s
        WHERE ${sql.join(filters, sql` AND `)}
        ORDER BY ${order}
        LIMIT ${ADMIN_PAGE_SIZE} OFFSET ${(page - 1) * ADMIN_PAGE_SIZE}
      )
      SELECT p.id, p.title_ar, p.title_latin, p.dialect, p.source, p.status, p.total, ${ARTISTS_OF("p")} AS artists
      FROM page p
      ORDER BY ${order}`);
    return res.rows;
  });

  const total = rows.length > 0 ? Number(rows[0].total) : 0;
  return {
    items: rows.map((r) => ({
      id: r.id,
      titleAr: r.title_ar,
      titleLatin: r.title_latin,
      artists: r.artists,
      dialect: r.dialect,
      source: r.source,
      status: r.status,
    })),
    total,
    lastPage: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
    tooShort: false,
    artist,
  };
}

export interface AdminSong extends Song {
  status: "published" | "removed";
  removedReason: string | null;
  updatedAt: string; // updated_at::text, comparé tel quel (précision de PostgreSQL)
}

/** Une chanson, retirée comprise. Nul : identifiant mal formé ou inconnu. */
export async function getAdminSong(db: Executor, id: string): Promise<AdminSong | null> {
  if (typeof id !== "string" || !isUuid(id)) return null;
  const res = await db.execute<{
    id: string;
    title_ar: string | null;
    title_latin: string | null;
    lyrics: string;
    lyrics_translit: string | null;
    translit_status: TranslitStatus;
    dialect: Dialect;
    source: SongSource;
    status: "published" | "removed";
    removed_reason: string | null;
    updated_at: string;
    artists: ArtistRef[];
  }>(sql`
    SELECT s.id, s.title_ar, s.title_latin, s.lyrics, s.lyrics_translit, s.translit_status, s.dialect, s.source,
      s.status, s.removed_reason, s.updated_at::text AS updated_at, ${ARTISTS_OF("s")} AS artists
    FROM songs s
    WHERE s.id = ${id}`);
  const r = res.rows[0];
  if (!r) return null;
  return {
    id: r.id,
    titleAr: r.title_ar,
    titleLatin: r.title_latin,
    lyrics: r.lyrics,
    lyricsTranslit: r.lyrics_translit,
    translitStatus: r.translit_status,
    dialect: r.dialect,
    source: r.source,
    artists: r.artists,
    status: r.status,
    removedReason: r.removed_reason,
    updatedAt: r.updated_at,
  };
}
