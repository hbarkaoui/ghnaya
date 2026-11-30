import "server-only";
import { sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { moderationEmail } from "@/lib/mail/moderationEmail";
import { type MailMessage, sendMail } from "@/lib/mail/transport";

/**
 * Prévient les contributeurs d'une chanson retirée sur signalement (conditions d'utilisation, « Signalements,
 * retraits et recours ») : chaque auteur d'une proposition acceptée sur cette chanson reçoit le motif et le
 * moyen de contester, dans sa langue. Un compte supprimé n'est plus auteur (`author_id` nul) : personne à
 * prévenir. Un envoi raté n'annule pas le retrait : il est compté et journalisé.
 */
export async function notifySongRemoved(
  db: Db,
  input: { songId: string; reason: string },
  send: (message: MailMessage) => Promise<void> = sendMail,
): Promise<{ sent: number; failed: number }> {
  const found = await db.execute<{ email: string; locale: "fr" | "ar"; title: string }>(sql`
    SELECT DISTINCT u.email, u.locale, coalesce(s.title_ar, s.title_latin, '') AS title
    FROM song_revisions r
    JOIN users u ON u.id = r.author_id
    JOIN songs s ON s.id = r.published_song_id
    WHERE r.published_song_id = ${input.songId} AND r.status = 'approved'`);
  let sent = 0;
  let failed = 0;
  for (const row of found.rows) {
    try {
      await send({ to: row.email, ...moderationEmail({ kind: "songRemoved", reason: input.reason, title: row.title }, row.locale) });
      sent += 1;
    } catch {
      failed += 1;
    }
  }
  if (failed > 0) console.error(JSON.stringify({ event: "removal_notice_failed", songId: input.songId, failed }));
  return { sent, failed };
}
