// La playlist « Favoris » d'un compte (spec 2026-12-05 § 2). Sans `server-only` ni droits : l'appelant a vérifié
// qui agit, et pour un ajout que la chanson est publiée.
import { sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { removeItem } from "./edit";
import { appendSong, editItems } from "./write";

/** Identifiant de la playlist de favoris du compte, créée si elle manque. */
export async function ensureFavorites(db: Db, userId: string): Promise<string> {
  // Le nom écrit n'est jamais affiché : chaque écran montre celui de la langue (`playlistName`).
  await db.execute(sql`
    INSERT INTO playlists (name, owner_user_id, created_by, is_favorites)
    VALUES ('Favoris', ${userId}, ${userId}, true)
    ON CONFLICT (owner_user_id) WHERE is_favorites DO NOTHING`);
  const res = await db.execute<{ id: string }>(sql`
    SELECT id FROM playlists WHERE owner_user_id = ${userId} AND is_favorites`);
  return res.rows[0].id;
}

/** Met la chanson dans les favoris, ou l'en retire. Redire le même état ne change rien. */
export async function setFavorite(db: Db, userId: string, songId: string, on: boolean): Promise<void> {
  const playlistId = await ensureFavorites(db, userId);
  if (on) await appendSong(db, playlistId, songId);
  else await editItems(db, playlistId, (items) => removeItem(items, songId));
}
