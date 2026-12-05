// Chansons en double (spec 2026-12-05 § 1.1) : des chansons publiées, hors contributions, de même premier artiste, de
// même source, dont la partie « titre » de la clé de dédoublonnage est identique. L'appelant a vérifié le droit.
import { sql } from "drizzle-orm";
import type { Db, Executor } from "@/lib/db/client";
import { inList } from "@/lib/db/sqlList";
import type { Dialect } from "@/lib/db/schema";
import { isUuid } from "@/lib/db/uuid";
import type { SongSource } from "@/types/catalog";
import { ADMIN_PAGE_SIZE } from "./events";

export interface DuplicateSong {
  id: string;
  titleAr: string | null;
  titleLatin: string | null;
  source: SongSource;
}

export interface DuplicateArtist {
  id: string;
  nameAr: string | null;
  nameLatin: string | null;
}

export interface ComparedSong extends DuplicateSong {
  dialect: Dialect;
  lyrics: string;
  /** Lignes non vides des paroles. */
  lineCount: number;
  playlistCount: number;
}

/** Premier artiste de la chanson jointe par `f` : aucune autre ligne ne la précède au générique. */
const MAIN_ARTIST = sql.raw(
  "NOT EXISTS (SELECT 1 FROM song_artists o WHERE o.song_id = f.song_id AND o.position < f.position)",
);
const CANDIDATE = sql.raw("s.status = 'published' AND s.source <> 'contribution'");
/** La partie « titre » de la clé : un renommage ou une fusion d'artistes ne change que la partie « artiste ». */
const TITLE_KEY = sql.raw("substr(s.dedupe_key, strpos(s.dedupe_key, '|') + 1)");

/** Les groupes de doublons, de tous les artistes ou d'un seul. */
const groups = (artistId?: string) => sql`
  SELECT f.artist_id,
    json_agg(json_build_object('id', s.id, 'titleAr', s.title_ar, 'titleLatin', s.title_latin, 'source', s.source)
      ORDER BY COALESCE(s.title_latin, s.title_ar), s.id) AS songs,
    min(COALESCE(s.title_latin, s.title_ar)) AS first_title, min(s.id::text) AS first_id
  FROM song_artists f JOIN songs s ON s.id = f.song_id
  WHERE ${CANDIDATE} AND ${MAIN_ARTIST} ${artistId ? sql`AND f.artist_id = ${artistId}` : sql``}
  GROUP BY f.artist_id, s.source, ${TITLE_KEY}
  HAVING count(*) > 1`;

/** Les groupes d'un artiste, rangés par titre. */
export async function probableDuplicates(db: Db, artistId: string): Promise<DuplicateSong[][]> {
  if (!isUuid(artistId)) return [];
  const res = await db.execute<{ songs: DuplicateSong[] }>(sql`
    SELECT songs FROM (${groups(artistId)}) g ORDER BY first_title, first_id`);
  return res.rows.map((r) => r.songs);
}

export async function duplicateCount(db: Db): Promise<number> {
  const res = await db.execute<{ total: string }>(sql`SELECT count(*) AS total FROM (${groups()}) g`);
  return Number(res.rows[0].total);
}

/** Une page des groupes de tous les artistes, rangés par nom d'artiste puis par titre. */
export async function allDuplicates(
  db: Db,
  page: number,
): Promise<{ groups: { artist: DuplicateArtist; songs: DuplicateSong[] }[]; total: number; lastPage: number }> {
  const total = await duplicateCount(db);
  const res = await db.execute<{ id: string; name_ar: string | null; name_latin: string | null; songs: DuplicateSong[] }>(sql`
    SELECT a.id, a.name_ar, a.name_latin, g.songs
    FROM (${groups()}) g JOIN artists a ON a.id = g.artist_id
    ORDER BY COALESCE(a.name_latin, a.name_ar), a.id, g.first_title, g.first_id
    LIMIT ${ADMIN_PAGE_SIZE} OFFSET ${(page - 1) * ADMIN_PAGE_SIZE}`);
  return {
    groups: res.rows.map((r) => ({ artist: { id: r.id, nameAr: r.name_ar, nameLatin: r.name_latin }, songs: r.songs })),
    total,
    lastPage: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
  };
}

/**
 * Le premier artiste commun si ces chansons (au moins deux, distinctes) appartiennent au même groupe de doublons.
 * `lock` les verrouille, dans l'ordre des identifiants, pour la durée de la transaction.
 */
export async function duplicateGroupOf(
  db: Executor,
  ids: string[],
  lock = false,
): Promise<{ artistId: string } | "notFound" | "notDuplicates"> {
  if (!ids.every(isUuid)) return "notFound";
  if (ids.length < 2 || new Set(ids).size !== ids.length) return "notDuplicates";
  const res = await db.execute<{ candidate: boolean; group_key: string; artist_id: string | null }>(sql`
    SELECT (${CANDIDATE}) AS candidate, s.source || '|' || ${TITLE_KEY} AS group_key,
      (SELECT f.artist_id FROM song_artists f WHERE f.song_id = s.id ORDER BY f.position LIMIT 1) AS artist_id
    FROM songs s WHERE s.id IN (${inList(ids)}) ORDER BY s.id ${lock ? sql`FOR UPDATE` : sql``}`);
  if (res.rows.length !== ids.length) return "notFound";
  const [first] = res.rows;
  const same = res.rows.every((r) => r.candidate && r.group_key === first.group_key && r.artist_id === first.artist_id);
  return same && first.artist_id ? { artistId: first.artist_id } : "notDuplicates";
}

/** Les versions à comparer, dans l'ordre demandé ; `null` si ce n'est pas un groupe de doublons. */
export async function songsToCompare(
  db: Db,
  ids: string[],
): Promise<{ artist: DuplicateArtist; songs: ComparedSong[] } | null> {
  const group = await duplicateGroupOf(db, ids);
  if (typeof group === "string") return null;
  const artist = await db.execute<{ name_ar: string | null; name_latin: string | null }>(
    sql`SELECT name_ar, name_latin FROM artists WHERE id = ${group.artistId}`,
  );
  const res = await db.execute<{
    id: string;
    title_ar: string | null;
    title_latin: string | null;
    source: SongSource;
    dialect: Dialect;
    lyrics: string;
    playlist_count: string;
  }>(sql`
    SELECT s.id, s.title_ar, s.title_latin, s.source, s.dialect, s.lyrics,
      (SELECT count(*) FROM playlist_items i WHERE i.song_id = s.id) AS playlist_count
    FROM songs s WHERE s.id IN (${inList(ids)})`);
  const byId = new Map(res.rows.map((r) => [r.id, r]));
  return {
    artist: { id: group.artistId, nameAr: artist.rows[0].name_ar, nameLatin: artist.rows[0].name_latin },
    songs: ids.map((id) => {
      const r = byId.get(id)!;
      return {
        id,
        titleAr: r.title_ar,
        titleLatin: r.title_latin,
        source: r.source,
        dialect: r.dialect,
        lyrics: r.lyrics,
        lineCount: r.lyrics.split("\n").filter((line) => line.trim() !== "").length,
        playlistCount: Number(r.playlist_count),
      };
    }),
  };
}
