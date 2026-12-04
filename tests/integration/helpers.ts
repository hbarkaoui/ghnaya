import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";

export async function resetDb(): Promise<void> {
  await db.execute(sql`TRUNCATE admin_events, reports, song_revisions, playlist_items, playlists, club_members, clubs, verifications, accounts, sessions,
    users, song_artists, songs, artist_redirects, artists, rate_limits CASCADE`);
}
