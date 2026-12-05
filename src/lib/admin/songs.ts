// Écritures des chansons depuis `/admin/chansons` (spec 2026-12-04 § 5.2 et § 5.3). L'appelant (Server Action) a
// vérifié le droit (`requireAdmin`) et les entrées (`validateProposal`, motif, `parseBulk`).
import "server-only";
import { sql, TransactionRollbackError } from "drizzle-orm";
import { lockArtistKeys } from "@/lib/catalog/artistRedirects";
import type { Db } from "@/lib/db/client";
import { inList } from "@/lib/db/sqlList";
import { restoreSong } from "@/lib/moderation/reportWrite";
import { approveRevision, createRevision } from "@/lib/moderation/revisionWrite";
import type { ProposalPayload } from "@/types/proposal";
import { type Actor, logAdminEvent } from "./events";
import type { BulkInput } from "./songBulk";

export type PublishResult =
  | { ok: true; songId: string }
  | { ok: false; error: "songMissing" | "songRemoved" | "changedMeanwhile" | "pendingExists" };

/**
 * Publie directement un ajout (`songId` nul) ou une modification : une proposition de l'admin, aussitôt
 * approuvée par lui, en une transaction. Sa ligne `song_revisions` est la trace de l'écriture. `readAt` est
 * l'`updatedAt` lu à l'ouverture du formulaire : une chanson écrite depuis n'est pas écrasée.
 */
export async function publishSong(
  db: Db,
  input: { adminId: string; songId: string | null; readAt: string | null; payload: ProposalPayload },
): Promise<PublishResult> {
  try {
    return await db.transaction(async (tx): Promise<PublishResult> => {
      // Avant le verrou de la chanson : `approveRevision` le reprend, trop tard pour l'ordre des verrous.
      await lockArtistKeys(tx, "shared");
      if (input.songId !== null) {
        const found = await tx.execute<{ status: "published" | "removed"; updated_at: string }>(sql`
          SELECT status, updated_at::text AS updated_at FROM songs WHERE id = ${input.songId} FOR UPDATE`);
        const song = found.rows[0];
        if (!song) return { ok: false, error: "songMissing" };
        if (song.status === "removed") return { ok: false, error: "songRemoved" };
        if (song.updated_at !== input.readAt) return { ok: false, error: "changedMeanwhile" };
      }
      const created = await createRevision(tx, { authorId: input.adminId, songId: input.songId, payload: input.payload });
      // La seule erreur possible est `pendingExists` ; la transaction, abandonnée par PostgreSQL, est annulée.
      if (!created.ok) return tx.rollback();
      const approved = await approveRevision(tx, { revisionId: created.id, reviewerId: input.adminId, note: null });
      // Impossible tant que la chanson est verrouillée : lever annule aussi la proposition.
      if (!approved.ok) throw new Error(`approveRevision: ${approved.error}`);
      return approved;
    });
  } catch (error) {
    if (error instanceof TransactionRollbackError) return { ok: false, error: "pendingExists" };
    throw error;
  }
}

/** Colonnes d'un retrait décidé au dashboard : protégé des imports et hors du rétablissement en masse. */
const removal = (reason: string) =>
  sql`status = 'removed', removed_reason = ${reason}, removed_by_bulk = false, import_locked = true`;

/**
 * Retrait doux, protégé des imports et hors du rétablissement en masse, tracé au journal dans la même
 * transaction. Les signalements ouverts restent à traiter.
 */
export function removeSong(
  db: Db,
  actor: Actor,
  songId: string,
  reason: string,
): Promise<"removed" | "notPublished" | "notFound"> {
  return db.transaction(async (tx) => {
    const updated = await tx.execute(sql`
      UPDATE songs SET ${removal(reason)}, updated_at = now()
      WHERE id = ${songId} AND status = 'published'
      RETURNING id`);
    if (updated.rows.length === 0) {
      const found = await tx.execute(sql`SELECT 1 FROM songs WHERE id = ${songId}`);
      return found.rows.length > 0 ? "notPublished" : "notFound";
    }
    await logAdminEvent(tx, actor, { action: "songs_removed", targetType: "song", targetId: songId, details: { reason } });
    return "removed";
  });
}

/** Annule un retrait (le verrou d'import reste posé), tracé au journal dans la même transaction. */
export function restoreSongByAdmin(db: Db, actor: Actor, songId: string): Promise<"restored" | "notRemoved"> {
  return db.transaction(async (tx) => {
    const result = await restoreSong(tx, songId);
    if (result === "restored") {
      await logAdminEvent(tx, actor, { action: "songs_restored", targetType: "song", targetId: songId, details: {} });
    }
    return result;
  });
}

/** Ce qu'une action en lot écrit, sur quelles chansons, et sa ligne au journal. */
function bulkChange(input: BulkInput) {
  switch (input.action) {
    case "dialect":
      return {
        set: sql`dialect = ${input.dialect}, import_locked = true`,
        where: sql`status = 'published' AND dialect <> ${input.dialect}`,
        action: "songs_dialect_changed" as const,
        details: { dialect: input.dialect },
      };
    case "remove":
      return {
        set: removal(input.reason),
        where: sql`status = 'published'`,
        action: "songs_removed" as const,
        details: { reason: input.reason },
      };
    case "restore":
      return {
        set: sql`status = 'published', removed_reason = NULL, removed_by_bulk = false, merged_into_id = NULL`,
        where: sql`status = 'removed'`,
        action: "songs_restored" as const,
        details: {},
      };
  }
}

/**
 * Action en lot, en une transaction : les chansons dont l'état ne s'y prête pas (et les identifiants inconnus) sont
 * ignorées ; une seule ligne au journal pour les chansons changées.
 */
export function bulkSongs(db: Db, actor: Actor, input: BulkInput): Promise<{ changed: string[]; ignored: number }> {
  const { set, where, action, details } = bulkChange(input);
  return db.transaction(async (tx) => {
    const updated = await tx.execute<{ id: string }>(sql`
      UPDATE songs SET ${set}, updated_at = now() WHERE id IN (${inList(input.ids)}) AND ${where} RETURNING id`);
    const changed = updated.rows.map((row) => row.id);
    if (changed.length > 0) {
      await logAdminEvent(tx, actor, {
        action,
        targetType: "song",
        targetId: null,
        details: { count: changed.length, songIds: changed, ...details },
      });
    }
    return { changed, ignored: input.ids.length - changed.length };
  });
}
