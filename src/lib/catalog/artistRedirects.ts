// Dashboard d'admin, lot 3 : redirections d'artistes (spec 2026-12-04 § 6.1). Sans `server-only` : les imports s'en servent.
import { eq, inArray, sql } from "drizzle-orm";
import type { Executor } from "@/lib/db/client";
import { artistRedirects, artists } from "@/lib/db/schema";
import { isUuid } from "@/lib/db/uuid";
import type { ProposalPayload, ProposedArtist } from "@/types/proposal";

/**
 * Verrou consultatif des clés d'artistes, tenu jusqu'à la fin de la transaction. L'import et l'approbation le
 * prennent partagé ; renommage, alias et fusion le prennent exclusif. À prendre AVANT tout verrou de ligne.
 */
export async function lockArtistKeys(tx: Executor, mode: "shared" | "exclusive"): Promise<void> {
  const lock = mode === "shared" ? sql`pg_advisory_xact_lock_shared` : sql`pg_advisory_xact_lock`;
  await tx.execute(sql`SELECT ${lock}(hashtext('artist_keys'))`);
}

/** Pose la redirection, sauf si la clé est vide, portée par un artiste, ou déjà redirigée (la première reste). */
export async function addRedirect(
  tx: Executor,
  identityKey: string,
  artistId: string,
  oldArtistId: string | null,
): Promise<void> {
  if (!identityKey) return;
  await tx.execute(sql`
    INSERT INTO artist_redirects (identity_key, artist_id, old_artist_id)
    SELECT ${identityKey}::text, ${artistId}::uuid, ${oldArtistId}::uuid
    WHERE NOT EXISTS (SELECT 1 FROM artists WHERE identity_key = ${identityKey})
    ON CONFLICT DO NOTHING`);
}

/**
 * L'artiste qui a absorbé `oldArtistId` ; nul s'il n'y en a pas, ou si l'identifiant est mal formé. Toutes les
 * lignes d'un même `old_artist_id` visent le même artiste : n'importe laquelle suffit, et les écritures
 * (`lib/admin/artists`) les déplacent ensemble.
 */
export async function redirectTargetOf(db: Executor, oldArtistId: string): Promise<string | null> {
  if (!isUuid(oldArtistId)) return null;
  const [row] = await db
    .select({ artistId: artistRedirects.artistId })
    .from(artistRedirects)
    .where(eq(artistRedirects.oldArtistId, oldArtistId))
    .limit(1);
  return row?.artistId ?? null;
}

/** Une proposition qui cite un artiste disparu le remplace par celui qui l'a absorbé, ou le recrée par son nom (`id` nul). */
export async function redirectGoneArtists(tx: Executor, payload: ProposalPayload): Promise<ProposalPayload> {
  const cited = payload.artists.flatMap((a) => a.id ?? []);
  if (cited.length === 0) return payload;
  const found = await tx.select({ id: artists.id }).from(artists).where(inArray(artists.id, cited));
  const present = new Set(found.map((row) => row.id));
  const replaced: ProposedArtist[] = [];
  for (const artist of payload.artists) {
    const gone = artist.id !== null && !present.has(artist.id);
    replaced.push(gone ? { ...artist, id: await redirectTargetOf(tx, artist.id!) } : artist);
  }
  return { ...payload, artists: replaced };
}
