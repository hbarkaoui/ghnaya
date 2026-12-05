// Lectures de `/admin/artistes` (spec 2026-12-04 § 3 et § 6.4). Chansons retirées comprises : l'appelant vérifie le
// droit (`requireAdmin`) avant.
import "server-only";
import { eq, sql } from "drizzle-orm";
import { matches } from "@/lib/catalog/artistSuggestions";
import type { Db } from "@/lib/db/client";
import { artistRedirects } from "@/lib/db/schema";
import { isUuid } from "@/lib/db/uuid";
import { normalizeLatin } from "@/lib/text/normalizeLatin";
import type { SongSource } from "@/types/catalog";
import type { AdminArtistFilters } from "./artistFilters";
import { freedKey } from "./artistNames";
import { ADMIN_PAGE_SIZE } from "./events";

export interface AdminArtistRow {
  id: string;
  nameAr: string | null;
  nameLatin: string | null;
  aliasCount: number;
  songCount: number; // toutes, retirées comprises
}

/**
 * Une page d'artistes, par nom. La recherche porte sur les noms et les alias ; une saisie qui ne donne aucune
 * condition montre tout. Au-delà de la dernière page, la liste est vide et le total vaut 0.
 */
export async function listAdminArtists(
  db: Db,
  { q, page }: AdminArtistFilters,
): Promise<{ items: AdminArtistRow[]; total: number; lastPage: number }> {
  const clauses = q ? matches(q, true) : [];
  const res = await db.execute<{
    id: string;
    name_ar: string | null;
    name_latin: string | null;
    alias_count: number;
    song_count: string;
    total: string;
  }>(sql`
    SELECT a.id, a.name_ar, a.name_latin, cardinality(a.aliases) AS alias_count,
      (SELECT count(*) FROM song_artists sa WHERE sa.artist_id = a.id) AS song_count,
      count(*) OVER () AS total
    FROM artists a
    WHERE ${clauses.length > 0 ? sql.join(clauses, sql` OR `) : sql`true`}
    ORDER BY COALESCE(a.name_latin, a.name_ar), a.id
    LIMIT ${ADMIN_PAGE_SIZE} OFFSET ${(page - 1) * ADMIN_PAGE_SIZE}`);
  const total = res.rows.length > 0 ? Number(res.rows[0].total) : 0;
  return {
    items: res.rows.map((r) => ({
      id: r.id,
      nameAr: r.name_ar,
      nameLatin: r.name_latin,
      aliasCount: r.alias_count,
      songCount: Number(r.song_count),
    })),
    total,
    lastPage: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
  };
}

export interface AdminArtist {
  id: string;
  nameAr: string | null;
  nameLatin: string | null;
  /**
   * `redirected` : retirer l'alias supprimerait une redirection ; `oldAddress` : une redirection qui porte un artiste
   * absorbé. `fromMerge` ne sert qu'au badge : après un renommage, il peut désigner un autre alias.
   */
  aliases: { name: string; fromMerge: boolean; redirected: boolean; oldAddress: boolean }[];
  songCount: number; // toutes, retirées comprises
  hasPublishedSong: boolean; // sans elle, pas de page publique
}

/** Un artiste. Nul : identifiant mal formé ou inconnu. */
export async function getAdminArtist(db: Db, id: string): Promise<AdminArtist | null> {
  if (!isUuid(id)) return null;
  const res = await db.execute<{
    id: string;
    name_ar: string | null;
    name_latin: string | null;
    aliases: string[];
    song_count: string;
    published: boolean;
  }>(sql`
    SELECT a.id, a.name_ar, a.name_latin, a.aliases,
      (SELECT count(*) FROM song_artists sa WHERE sa.artist_id = a.id) AS song_count,
      EXISTS (SELECT 1 FROM song_artists sa JOIN songs s ON s.id = sa.song_id
        WHERE sa.artist_id = a.id AND s.status = 'published') AS published
    FROM artists a
    WHERE a.id = ${id}`);
  const r = res.rows[0];
  if (!r) return null;
  const redirects = await db
    .select({ key: artistRedirects.identityKey, oldArtistId: artistRedirects.oldArtistId })
    .from(artistRedirects)
    .where(eq(artistRedirects.artistId, id));
  const oldIds = new Map(redirects.map((row) => [row.key, row.oldArtistId]));
  const names = { nameAr: r.name_ar, nameLatin: r.name_latin, aliases: r.aliases };
  return {
    id: r.id,
    nameAr: r.name_ar,
    nameLatin: r.name_latin,
    aliases: r.aliases.map((name) => {
      const freed = freedKey(names, name);
      return {
        name,
        fromMerge: !!oldIds.get(normalizeLatin(name)),
        redirected: freed !== null && oldIds.has(freed),
        oldAddress: freed !== null && !!oldIds.get(freed),
      };
    }),
    songCount: Number(r.song_count),
    hasPublishedSong: r.published,
  };
}

export interface DuplicateSong {
  id: string;
  titleAr: string | null;
  titleLatin: string | null;
  source: SongSource;
}

/**
 * Chansons publiées et importées dont l'artiste est principal, groupées par même source et même titre (2 au moins).
 * Le titre comparé est la part titre de la clé de dédoublonnage : renommage et fusion n'en changent que la part
 * artiste, elle survit donc à la correction d'un des titres.
 */
export async function probableDuplicates(db: Db, artistId: string): Promise<DuplicateSong[][]> {
  if (!isUuid(artistId)) return [];
  const res = await db.execute<{ songs: DuplicateSong[] }>(sql`
    SELECT json_agg(json_build_object('id', s.id, 'titleAr', s.title_ar, 'titleLatin', s.title_latin,
      'source', s.source) ORDER BY COALESCE(s.title_latin, s.title_ar), s.id) AS songs
    FROM song_artists f JOIN songs s ON s.id = f.song_id
    WHERE f.artist_id = ${artistId} AND s.status = 'published' AND s.source <> 'contribution'
      AND NOT EXISTS (SELECT 1 FROM song_artists o WHERE o.song_id = f.song_id AND o.position < f.position)
    GROUP BY s.source, substr(s.dedupe_key, strpos(s.dedupe_key, '|') + 1)
    HAVING count(*) > 1
    ORDER BY min(COALESCE(s.title_latin, s.title_ar)), min(s.id::text)`);
  return res.rows.map((r) => r.songs);
}
