import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import type { VideoState } from "./types";

/** Un résultat de recherche de plus de 30 jours ne compte plus, même si la tâche de nuit n'a pas tourné. */
export async function readVideo(songId: string): Promise<VideoState> {
  const res = await db.execute<{ video_id: string | null; manual: boolean }>(sql`
    SELECT video_id, manual FROM song_videos
    WHERE song_id = ${songId} AND (manual OR fetched_at > now() - interval '30 days')`);
  const row = res.rows[0];
  if (!row) return { kind: "unknown" };
  return row.video_id ? { kind: "found", videoId: row.video_id, manual: row.manual } : { kind: "none", manual: row.manual };
}

export async function saveSearch(songId: string, videoId: string | null): Promise<void> {
  await db.execute(sql`
    INSERT INTO song_videos (song_id, video_id) VALUES (${songId}, ${videoId})
    ON CONFLICT (song_id) DO UPDATE SET video_id = excluded.video_id, fetched_at = now()
    WHERE NOT song_videos.manual`);
}

export async function saveManual(songId: string, videoId: string | null): Promise<void> {
  await db.execute(sql`
    INSERT INTO song_videos (song_id, video_id, manual) VALUES (${songId}, ${videoId}, true)
    ON CONFLICT (song_id) DO UPDATE SET video_id = excluded.video_id, manual = true, fetched_at = now()`);
}

export async function forgetVideo(songId: string): Promise<void> {
  await db.execute(sql`DELETE FROM song_videos WHERE song_id = ${songId}`);
}
