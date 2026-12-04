// Écritures des chansons depuis `/admin/chansons` (spec 2026-12-04 § 5.2). L'appelant (Server Action) a vérifié
// le droit (`requireAdmin`) et le formulaire (`validateProposal`).
import "server-only";
import { sql, TransactionRollbackError } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { approveRevision, createRevision } from "@/lib/moderation/revisionWrite";
import type { ProposalPayload } from "@/types/proposal";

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
