// Plan 1, tâche 15 : recalcule les colonnes de recherche après un changement de `lib/text` (table des
// consonnes, normalisation), sans relancer d'import. La clé de dédoublonnage contient la clé du titre :
// elle est recalculée aussi, sinon le prochain import créerait en double les chansons concernées.
import { sql } from "drizzle-orm";
import { artistSearchColumns } from "@/lib/catalog/searchColumns";
import { computeSongIndex, SONG_INDEX_COLUMNS, type SongIndexRow } from "@/lib/catalog/songIndex";
import { songDedupeKey } from "@/lib/catalog/songs";
import type { Db } from "@/lib/db/client";

export interface ReindexReport {
  artistsUpdated: number;
  songsUpdated: number;
  /** Chansons dont la nouvelle clé de dédoublonnage est déjà prise : leur ancienne clé est gardée. */
  dedupeConflicts: number;
}

const BATCH = 500;
const MAX_LOGGED_CONFLICTS = 20;
const FIRST_ID = "00000000-0000-0000-0000-000000000000";

interface ArtistRow extends Record<string, unknown> {
  id: string;
  name_ar: string | null;
  name_latin: string | null;
  aliases: string[];
  search_ar: string;
  search_latin: string;
  search_key: string;
}

interface SongRow extends SongIndexRow {
  search_ar: string;
  search_latin: string;
  search_key: string;
  lyrics_search_ar: string;
  lyrics_search_key: string;
  title_search_ar: string;
  title_search_latin: string;
  title_search_key: string;
}

async function reindexArtists(db: Db): Promise<number> {
  let updated = 0;
  for (let last = FIRST_ID; ; ) {
    const res = await db.execute<ArtistRow>(sql`
      SELECT id, name_ar, name_latin, aliases, search_ar, search_latin, search_key
      FROM artists WHERE id > ${last}::uuid ORDER BY id LIMIT ${BATCH}`);
    if (res.rows.length === 0) return updated;
    await db.transaction(async (tx) => {
      for (const a of res.rows) {
        const c = artistSearchColumns({ nameAr: a.name_ar, nameLatin: a.name_latin, aliases: a.aliases });
        if (c.searchAr === a.search_ar && c.searchLatin === a.search_latin && c.searchKey === a.search_key) continue;
        await tx.execute(sql`UPDATE artists SET search_ar = ${c.searchAr}, search_latin = ${c.searchLatin},
          search_key = ${c.searchKey} WHERE id = ${a.id}`);
        updated += 1;
      }
    });
    last = res.rows[res.rows.length - 1].id;
  }
}

async function reindexSongs(db: Db, log: (line: string) => void): Promise<Omit<ReindexReport, "artistsUpdated">> {
  const report = { songsUpdated: 0, dedupeConflicts: 0 };
  for (let last = FIRST_ID; ; ) {
    const res = await db.execute<SongRow>(sql`
      SELECT ${SONG_INDEX_COLUMNS}, s.search_ar, s.search_latin, s.search_key, s.lyrics_search_ar, s.lyrics_search_key,
        s.title_search_ar, s.title_search_latin, s.title_search_key
      FROM songs s WHERE s.id > ${last}::uuid ORDER BY s.id LIMIT ${BATCH}`);
    if (res.rows.length === 0) return report;
    await db.transaction(async (tx) => {
      for (const s of res.rows) {
        const title = s.title_ar ?? s.title_latin;
        const wanted = s.artists[0] && title ? songDedupeKey(s.artists[0].identityKey, title) : s.dedupe_key;
        const { columns: c, dedupeKey, conflict } = await computeSongIndex(tx, s, wanted);
        if (conflict) {
          report.dedupeConflicts += 1;
          if (report.dedupeConflicts <= MAX_LOGGED_CONFLICTS) {
            log(`Clé de dédoublonnage « ${conflict.wanted} » déjà prise : chanson ${s.id} gardée telle quelle, voir ${conflict.takenBy}`);
          }
        }
        const same =
          dedupeKey === s.dedupe_key &&
          c.searchAr === s.search_ar &&
          c.searchLatin === s.search_latin &&
          c.searchKey === s.search_key &&
          c.lyricsSearchAr === s.lyrics_search_ar &&
          c.lyricsSearchKey === s.lyrics_search_key &&
          c.titleSearchAr === s.title_search_ar &&
          c.titleSearchLatin === s.title_search_latin &&
          c.titleSearchKey === s.title_search_key;
        if (same) continue;
        await tx.execute(sql`UPDATE songs SET dedupe_key = ${dedupeKey}, search_ar = ${c.searchAr},
          search_latin = ${c.searchLatin}, search_key = ${c.searchKey}, lyrics_search_ar = ${c.lyricsSearchAr},
          lyrics_search_key = ${c.lyricsSearchKey}, title_search_ar = ${c.titleSearchAr},
          title_search_latin = ${c.titleSearchLatin}, title_search_key = ${c.titleSearchKey} WHERE id = ${s.id}`);
        report.songsUpdated += 1;
      }
    });
    last = res.rows[res.rows.length - 1].id;
    log(`… ${report.songsUpdated} chansons mises à jour`);
  }
}

/** Idempotent : relancé, il ne change plus rien. Ne touche ni `updated_at`, ni le statut, ni le contenu. */
export async function reindexSearch(db: Db, log: (line: string) => void = () => undefined): Promise<ReindexReport> {
  const artistsUpdated = await reindexArtists(db);
  return { artistsUpdated, ...(await reindexSongs(db, log)) };
}
