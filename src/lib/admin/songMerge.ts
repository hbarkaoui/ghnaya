// Fusion de chansons en double (spec 2026-12-05 § 1.3). L'appelant (Server Action) a vérifié le droit (`requireAdmin`).
import "server-only";
import { eq, sql } from "drizzle-orm";
import { lockArtistKeys } from "@/lib/catalog/artistRedirects";
import { computeSongIndex, SONG_INDEX_COLUMNS, type SongIndexRow } from "@/lib/catalog/songIndex";
import type { Db } from "@/lib/db/client";
import { playlistItems } from "@/lib/db/schema";
import { inList } from "@/lib/db/sqlList";
import { mergeItems } from "@/lib/playlist/edit";
import { duplicateGroupOf } from "./duplicates";
import { type Actor, logAdminEvent } from "./events";

export type MergeSongsResult = "merged" | "notFound" | "notDuplicates" | "pendingProposal";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

type Version = SongIndexRow & { lyrics_translit: string | null; translit_status: string };

/**
 * Garde `keepId` et retire les autres versions de son groupe, en une transaction : titres manquants repris, playlists
 * (favoris compris) mises à jour, anciennes adresses renvoyées vers la version gardée, une ligne au journal.
 */
export function mergeSongs(db: Db, actor: Actor, keepId: string, otherIds: string[]): Promise<MergeSongsResult> {
  return db.transaction(async (tx): Promise<MergeSongsResult> => {
    await lockArtistKeys(tx, "shared");
    const group = await duplicateGroupOf(tx, [keepId, ...otherIds], true);
    if (typeof group === "string") return group;
    // Sa chanson verrouillée, aucune proposition ne peut arriver d'ici la fin de la transaction.
    const pending = await tx.execute(sql`
      SELECT 1 FROM song_revisions WHERE status = 'pending' AND song_id IN (${inList(otherIds)}) LIMIT 1`);
    if (pending.rows.length > 0) return "pendingProposal";

    const title = await keepVersion(tx, keepId, otherIds);
    const updatedPlaylists = await replaceInPlaylists(tx, keepId, otherIds);
    // Retrait protégé des imports et hors du rétablissement en masse, comme un retrait décidé au dashboard.
    await tx.execute(sql`
      UPDATE songs SET status = 'removed', removed_reason = ${`Fusionnée avec « ${title} »`}, removed_by_bulk = false,
        import_locked = true, merged_into_id = ${keepId}, updated_at = now()
      WHERE id IN (${inList(otherIds)})`);
    // Les adresses d'une fusion précédente suivent.
    await tx.execute(sql`UPDATE songs SET merged_into_id = ${keepId} WHERE merged_into_id IN (${inList(otherIds)})`);
    await logAdminEvent(tx, actor, {
      action: "songs_merged",
      targetType: "song",
      targetId: keepId,
      details: { count: otherIds.length, songIds: otherIds, playlists: updatedPlaylists },
    });
    return "merged";
  });
}

/**
 * Complète la version gardée (titre manquant ; translittération manquante, à paroles identiques seulement) et la
 * protège toujours des imports : sans cela, un import pourrait lui donner la référence d'une version retirée et
 * s'arrêter sur la contrainte d'unicité. Rend son titre.
 */
async function keepVersion(tx: Tx, keepId: string, otherIds: string[]): Promise<string> {
  const res = await tx.execute<Version>(sql`
    SELECT ${SONG_INDEX_COLUMNS}, s.lyrics_translit, s.translit_status
    FROM songs s WHERE s.id IN (${inList([keepId, ...otherIds])})`);
  const byId = new Map(res.rows.map((r) => [r.id, r]));
  const kept = byId.get(keepId)!;
  const others = otherIds.map((id) => byId.get(id)!);
  const translit = kept.lyrics_translit
    ? kept
    : (others.find((o) => o.lyrics_translit && o.lyrics === kept.lyrics) ?? kept);
  const completed: Version = {
    ...kept,
    title_ar: kept.title_ar ?? others.find((o) => o.title_ar)?.title_ar ?? null,
    title_latin: kept.title_latin ?? others.find((o) => o.title_latin)?.title_latin ?? null,
    lyrics_translit: translit.lyrics_translit,
    translit_status: translit.translit_status,
  };
  // La clé de dédoublonnage ne bouge pas : l'import suivant doit encore reconnaître la chanson.
  const { columns } = await computeSongIndex(tx, completed, kept.dedupe_key);
  await tx.execute(sql`
    UPDATE songs SET title_ar = ${completed.title_ar}, title_latin = ${completed.title_latin},
      lyrics_translit = ${completed.lyrics_translit}, translit_status = ${completed.translit_status}::translit_status,
      search_ar = ${columns.searchAr}, search_latin = ${columns.searchLatin}, search_key = ${columns.searchKey},
      lyrics_search_ar = ${columns.lyricsSearchAr}, lyrics_search_key = ${columns.lyricsSearchKey},
      title_search_ar = ${columns.titleSearchAr}, title_search_latin = ${columns.titleSearchLatin},
      title_search_key = ${columns.titleSearchKey},
      import_locked = true, updated_at = now()
    WHERE id = ${keepId}`);
  return completed.title_latin ?? completed.title_ar ?? "";
}

/**
 * La version gardée prend la place des autres dans chaque playlist. La date de modification de la playlist ne bouge
 * pas : ce n'est pas un geste de son propriétaire.
 */
async function replaceInPlaylists(tx: Tx, keepId: string, otherIds: string[]): Promise<number> {
  // shortcut: chansons verrouillées avant les playlists, à l'inverse d'un ajout simultané ; l'interblocage possible
  // annule proprement l'une des deux transactions. Revoir l'ordre si les fusions deviennent fréquentes.
  const found = await tx.execute<{ id: string }>(sql`
    SELECT id FROM playlists
    WHERE id IN (SELECT playlist_id FROM playlist_items WHERE song_id IN (${inList(otherIds)}))
    ORDER BY id FOR UPDATE`);
  const others = new Set(otherIds);
  for (const { id } of found.rows) {
    const current = await tx
      .select({ position: playlistItems.position, songId: playlistItems.songId, note: playlistItems.note })
      .from(playlistItems)
      .where(eq(playlistItems.playlistId, id))
      .orderBy(playlistItems.position);
    const next = mergeItems(current, keepId, others);
    await tx.delete(playlistItems).where(eq(playlistItems.playlistId, id));
    await tx.insert(playlistItems).values(next.map((item) => ({ playlistId: id, ...item })));
  }
  return found.rows.length;
}
