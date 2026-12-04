// Écritures des artistes depuis `/admin/artistes` (spec 2026-12-04 § 6.2 à § 6.4). L'appelant (Server Action) a
// vérifié le droit (`requireAdmin`), la connexion récente pour la fusion et les noms (`parseArtistNames`).
// Chaque écriture tient en une transaction : verrou exclusif des clés d'artistes, puis les artistes, puis les chansons.
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { addRedirect, lockArtistKeys } from "@/lib/catalog/artistRedirects";
import { artistIdentityKey } from "@/lib/catalog/artists";
import { artistSearchColumns } from "@/lib/catalog/searchColumns";
import { computeSongIndex, SONG_INDEX_COLUMNS, type SongIndexRow } from "@/lib/catalog/songIndex";
import type { Db, Tx } from "@/lib/db/client";
import { artistRedirects, artists, songArtists, songRevisions } from "@/lib/db/schema";
import { inList } from "@/lib/db/sqlList";
import { isUuid } from "@/lib/db/uuid";
import { ARTIST_NAME_MAX_LENGTH } from "@/lib/contribution/validate";
import { normalizeLatin } from "@/lib/text/normalizeLatin";
import type { ProposedArtist } from "@/types/proposal";
import { type ArtistNameInput, cleanArtistName } from "./artistNames";
import { type Actor, logAdminEvent } from "./events";

type ArtistRow = typeof artists.$inferSelect;

export type RenameResult =
  | { ok: true; collisions: string[] }
  | { ok: false; error: "notFound" | "unchanged" }
  | { ok: false; error: "keyTaken"; artistId: string };

export type AliasResult =
  | { ok: true }
  | { ok: false; error: "notFound" | "already" | "invalid" }
  | { ok: false; error: "keyTaken"; artistId: string };

export type MergeResult =
  | { ok: true; songIds: string[]; collisions: string[] }
  | { ok: false; error: "notFound" | "same" };

/** Verrouille l'artiste ; `undefined` si l'identifiant est mal formé ou inconnu. */
async function lockArtist(tx: Tx, id: string): Promise<ArtistRow | undefined> {
  if (!isUuid(id)) return undefined;
  const [row] = await tx.select().from(artists).where(eq(artists.id, id)).for("update");
  return row;
}

/** L'autre artiste qui porte la clé, ou vers qui elle est redirigée. */
async function keyHolder(tx: Tx, identityKey: string, artistId: string): Promise<string | null> {
  const res = await tx.execute<{ id: string }>(sql`
    SELECT id FROM artists WHERE identity_key = ${identityKey} AND id <> ${artistId}
    UNION ALL
    SELECT artist_id FROM artist_redirects WHERE identity_key = ${identityKey} AND artist_id <> ${artistId}
    LIMIT 1`);
  return res.rows[0]?.id ?? null;
}

/** Écrit l'artiste et ses colonnes de recherche. */
async function writeArtist(
  tx: Tx,
  artist: ArtistRow,
  change: Partial<Pick<ArtistRow, "nameAr" | "nameLatin" | "identityKey" | "aliases">>,
): Promise<void> {
  await tx
    .update(artists)
    .set({ ...change, ...artistSearchColumns({ ...artist, ...change }), updatedAt: sql`now()` })
    .where(eq(artists.id, artist.id));
}

/**
 * Verrouille, par identifiant croissant, les chansons qui citent l'un des artistes, retirées comprises. Avec
 * `keyOwner` (clé d'identité qui change), aussi celles, hors contributions, qui ne le citent plus mais dont la clé de
 * dédoublonnage en dérive encore : sans elles, l'import sous l'ancien nom les créerait en double ou échouerait.
 */
async function lockSongs(tx: Tx, artistIds: string[], keyOwner?: string): Promise<string[]> {
  const derived =
    keyOwner === undefined
      ? sql``
      : sql`OR (s.source <> 'contribution' AND starts_with(s.dedupe_key, ${`${keyOwner}|`}))`;
  const res = await tx.execute<{ id: string }>(sql`
    SELECT s.id FROM songs s
    WHERE s.id IN (SELECT song_id FROM song_artists WHERE artist_id IN (${inList(artistIds)})) ${derived}
    ORDER BY s.id FOR UPDATE`);
  return res.rows.map((row) => row.id);
}

/** Les chansons qui citent l'artiste, par identifiant croissant. */
async function songsCiting(tx: Tx, artistId: string): Promise<string[]> {
  const rows = await tx
    .select({ id: songArtists.songId })
    .from(songArtists)
    .where(eq(songArtists.artistId, artistId))
    .orderBy(songArtists.songId);
  return rows.map((row) => row.id);
}

/**
 * La clé de dédoublonnage dont la part artiste passe de `from` à `to`. Sa part titre reste celle de l'import, même si
 * le titre a été corrigé depuis ; une clé dérivée d'un autre artiste ne change pas.
 */
function rekeyed(dedupeKey: string, { from, to }: { from: string; to: string }): string {
  return dedupeKey.startsWith(`${from}|`) ? to + dedupeKey.slice(from.length) : dedupeKey;
}

/**
 * Recalcule les colonnes de recherche des chansons (déjà verrouillées) et, avec `rekey`, la part artiste de leur clé
 * de dédoublonnage. Une clé déjà prise laisse l'ancienne et verrouille les deux chansons contre l'import, qui
 * écraserait sinon l'une avec les paroles de l'autre (§ 6.4). Renvoie les chansons restées sur leur ancienne clé.
 */
async function refreshSongs(tx: Tx, songIds: string[], rekey?: { from: string; to: string }): Promise<string[]> {
  if (songIds.length === 0) return [];
  const res = await tx.execute<SongIndexRow>(sql`
    SELECT ${SONG_INDEX_COLUMNS} FROM songs s WHERE s.id IN (${inList(songIds)}) ORDER BY s.id`);
  const collisions: string[] = [];
  for (const song of res.rows) {
    const wanted = rekey ? rekeyed(song.dedupe_key, rekey) : song.dedupe_key;
    const { columns: c, dedupeKey, conflict } = await computeSongIndex(tx, song, wanted);
    await tx.execute(sql`
      UPDATE songs SET dedupe_key = ${dedupeKey}, search_ar = ${c.searchAr}, search_latin = ${c.searchLatin},
        search_key = ${c.searchKey}, lyrics_search_ar = ${c.lyricsSearchAr}, lyrics_search_key = ${c.lyricsSearchKey},
        updated_at = now()
      WHERE id = ${song.id}`);
    if (conflict) {
      await tx.execute(sql`
        UPDATE songs SET import_locked = true, updated_at = now() WHERE id IN (${song.id}, ${conflict.takenBy})`);
      collisions.push(song.id);
    }
  }
  return collisions;
}

/** Les noms présents, sans doublon, hors ceux de `excluded`. */
function otherNames(candidates: Array<string | null>, excluded: Array<string | null>): string[] {
  return [...new Set(candidates.filter((name): name is string => !!name && !excluded.includes(name)))];
}

/**
 * Renomme l'artiste. Les anciens noms deviennent des alias et leurs clés mènent à lui, pour que l'import ne
 * recrée ni l'artiste ni ses chansons. Refusé si la nouvelle clé désigne un autre artiste (à fusionner).
 */
export function renameArtist(db: Db, actor: Actor, artistId: string, names: ArtistNameInput): Promise<RenameResult> {
  return db.transaction(async (tx): Promise<RenameResult> => {
    await lockArtistKeys(tx, "exclusive");
    const artist = await lockArtist(tx, artistId);
    if (!artist) return { ok: false, error: "notFound" };
    const before: ArtistNameInput = { nameAr: artist.nameAr, nameLatin: artist.nameLatin };
    const after: ArtistNameInput = { nameAr: names.nameAr, nameLatin: names.nameLatin };
    if (before.nameAr === after.nameAr && before.nameLatin === after.nameLatin) return { ok: false, error: "unchanged" };

    const identityKey = artistIdentityKey(after);
    const holder = await keyHolder(tx, identityKey, artist.id);
    if (holder) return { ok: false, error: "keyTaken", artistId: holder };

    const newNames = [after.nameAr, after.nameLatin];
    const oldNames = otherNames([before.nameAr, before.nameLatin], []);
    await writeArtist(tx, artist, { ...after, identityKey, aliases: otherNames([...artist.aliases, ...oldNames], newNames) });

    const [reclaimed] = await tx.delete(artistRedirects).where(eq(artistRedirects.identityKey, identityKey)).returning();
    // La clé reprise pouvait être la seule à garder l'adresse d'un artiste absorbé : l'ancienne clé en hérite.
    if (artist.identityKey !== identityKey) {
      await addRedirect(tx, artist.identityKey, artist.id, reclaimed?.oldArtistId ?? null);
    }
    for (const key of oldNames.map(normalizeLatin)) {
      if (key !== identityKey) await addRedirect(tx, key, artist.id, null);
    }

    const rekey = { from: artist.identityKey, to: identityKey };
    const toRefresh = await lockSongs(tx, [artist.id], rekey.from === rekey.to ? undefined : rekey.from);
    const count = (await songsCiting(tx, artist.id)).length;
    const collisions = await refreshSongs(tx, toRefresh, rekey);
    await logAdminEvent(tx, actor, {
      action: "artist_renamed",
      targetType: "artist",
      targetId: artist.id,
      details: { before, after, count, collisions },
    });
    return { ok: true, collisions };
  });
}

/** Écrit les alias, recalcule la recherche de l'artiste et de ses chansons, et trace le geste. */
async function saveAliases(
  tx: Tx,
  actor: Actor,
  artist: ArtistRow,
  aliases: string[],
  event: { action: "artist_alias_added" | "artist_alias_removed"; alias: string },
): Promise<void> {
  await writeArtist(tx, artist, { aliases });
  await refreshSongs(tx, await lockSongs(tx, [artist.id]));
  await logAdminEvent(tx, actor, {
    action: event.action,
    targetType: "artist",
    targetId: artist.id,
    details: { alias: event.alias },
  });
}

/** Ajoute un alias : la recherche le connaît, et l'import sous ce nom revient à cet artiste. */
export function addArtistAlias(db: Db, actor: Actor, artistId: string, alias: string): Promise<AliasResult> {
  const cleaned = cleanArtistName(alias);
  const key = normalizeLatin(cleaned);
  return db.transaction(async (tx): Promise<AliasResult> => {
    await lockArtistKeys(tx, "exclusive");
    const artist = await lockArtist(tx, artistId);
    if (!artist) return { ok: false, error: "notFound" };
    if (key === "" || cleaned.length > ARTIST_NAME_MAX_LENGTH) return { ok: false, error: "invalid" };
    if ([artist.nameAr, artist.nameLatin, ...artist.aliases].includes(cleaned)) return { ok: false, error: "already" };
    const holder = await keyHolder(tx, key, artist.id);
    if (holder) return { ok: false, error: "keyTaken", artistId: holder };

    // Sans effet si la clé est celle de l'artiste : `addRedirect` refuse une clé portée.
    await addRedirect(tx, key, artist.id, null);
    await saveAliases(tx, actor, artist, [...artist.aliases, cleaned], { action: "artist_alias_added", alias: cleaned });
    return { ok: true };
  });
}

/** Retire un alias, et sa redirection si plus aucun nom ne s'en sert : un import pourra recréer un artiste. */
export function removeArtistAlias(db: Db, actor: Actor, artistId: string, alias: string): Promise<"removed" | "notFound"> {
  return db.transaction(async (tx) => {
    await lockArtistKeys(tx, "exclusive");
    const artist = await lockArtist(tx, artistId);
    if (!artist || !artist.aliases.includes(alias)) return "notFound";
    const aliases = artist.aliases.filter((other) => other !== alias);

    const key = normalizeLatin(alias);
    const stillUsed = otherNames([artist.nameAr, artist.nameLatin, ...aliases], []).map(normalizeLatin);
    // La clé de l'artiste n'a jamais de redirection : rien à retirer pour elle.
    if (!stillUsed.includes(key)) {
      await tx
        .delete(artistRedirects)
        .where(and(eq(artistRedirects.identityKey, key), eq(artistRedirects.artistId, artist.id)));
    }
    await saveAliases(tx, actor, artist, aliases, { action: "artist_alias_removed", alias });
    return "removed";
  });
}

/** Les propositions en attente qui citent l'artiste absorbé citent celui qui reste, une seule fois. */
async function repointProposals(tx: Tx, mergedId: string, keep: ArtistRow): Promise<void> {
  const cited = JSON.stringify([{ id: mergedId }]);
  const pending = await tx
    .select({ id: songRevisions.id, payload: songRevisions.payload })
    .from(songRevisions)
    .where(sql`${songRevisions.status} = 'pending' AND ${songRevisions.payload}->'artists' @> ${cited}::jsonb`)
    .orderBy(songRevisions.id)
    .for("update");
  const kept: ProposedArtist = { id: keep.id, nameAr: keep.nameAr, nameLatin: keep.nameLatin };
  for (const { id, payload } of pending) {
    const list = payload.artists
      .map((artist) => (artist.id === mergedId ? kept : artist))
      .filter((artist, i, all) => artist.id === null || all.findIndex((other) => other.id === artist.id) === i);
    await tx
      .update(songRevisions)
      .set({ payload: { ...payload, artists: list }, updatedAt: sql`now()` })
      .where(eq(songRevisions.id, id));
  }
}

/** Fusionne `mergedId` dans `keepId`, en une transaction. Ne s'annule pas. */
export function mergeArtists(db: Db, actor: Actor, input: { keepId: string; mergedId: string }): Promise<MergeResult> {
  // Un même UUID écrit en majuscules ne doit pas passer pour un autre : l'artiste serait supprimé.
  const keepId = input.keepId.toLowerCase();
  const mergedId = input.mergedId.toLowerCase();
  return db.transaction(async (tx): Promise<MergeResult> => {
    await lockArtistKeys(tx, "exclusive");
    if (keepId === mergedId) return { ok: false, error: "same" };
    // Verrouillés par identifiant croissant.
    const locked = new Map<string, ArtistRow | undefined>();
    for (const id of [keepId, mergedId].sort()) locked.set(id, await lockArtist(tx, id));
    const keep = locked.get(keepId);
    const merged = locked.get(mergedId);
    if (!keep || !merged) return { ok: false, error: "notFound" };

    // Les chansons avant leurs lignes `song_artists`, comme l'import. Toutes celles verrouillées sont recalculées,
    // mais seules celles qui citaient l'absorbé comptent comme déplacées.
    const toRefresh = await lockSongs(tx, [keep.id, merged.id], merged.identityKey);
    const songIds = await songsCiting(tx, merged.id);
    // Une chanson qui cite les deux : la ligne gardée prend le meilleur rôle et la première place.
    await tx.execute(sql`
      UPDATE song_artists k SET role = CASE WHEN m.role = 'main' THEN m.role ELSE k.role END,
        position = LEAST(k.position, m.position)
      FROM song_artists m
      WHERE k.artist_id = ${keep.id} AND m.artist_id = ${merged.id} AND m.song_id = k.song_id`);
    await tx.execute(sql`
      DELETE FROM song_artists m WHERE m.artist_id = ${merged.id}
        AND EXISTS (SELECT 1 FROM song_artists k WHERE k.song_id = m.song_id AND k.artist_id = ${keep.id})`);
    await tx.execute(sql`UPDATE song_artists SET artist_id = ${keep.id} WHERE artist_id = ${merged.id}`);

    await writeArtist(tx, keep, {
      aliases: otherNames(
        [...keep.aliases, merged.nameAr, merged.nameLatin, ...merged.aliases],
        [keep.nameAr, keep.nameLatin],
      ),
    });
    // Avant la suppression, qui les emporterait. Une fusion antérieure garde son adresse.
    await tx
      .update(artistRedirects)
      .set({ artistId: keep.id, oldArtistId: sql`COALESCE(${artistRedirects.oldArtistId}, ${merged.id}::uuid)` })
      .where(eq(artistRedirects.artistId, merged.id));
    await repointProposals(tx, merged.id, keep);
    await tx.delete(artists).where(eq(artists.id, merged.id));
    // Après la suppression : `addRedirect` refuse une clé encore portée.
    for (const key of [merged.identityKey, ...otherNames([merged.nameAr, merged.nameLatin], []).map(normalizeLatin)]) {
      await addRedirect(tx, key, keep.id, merged.id);
    }

    const collisions = await refreshSongs(tx, toRefresh, { from: merged.identityKey, to: keep.identityKey });
    await logAdminEvent(tx, actor, {
      action: "artists_merged",
      targetType: "artist",
      targetId: keep.id,
      details: { mergedId: merged.id, mergedName: merged.nameLatin ?? merged.nameAr, count: songIds.length, songIds, collisions },
    });
    return { ok: true, songIds, collisions };
  });
}
