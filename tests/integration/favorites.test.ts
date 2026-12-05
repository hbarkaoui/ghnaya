// Favoris (spec 2026-12-05 § 2) : une playlist par compte, qu'on remplit avec le cœur.
import { readFile } from "node:fs/promises";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { playlists } from "@/lib/db/schema";
import { ensureFavorites, setFavorite } from "@/lib/playlist/favorites";
import { getPlaylist, personalPlaylistsOf } from "@/lib/playlist/queries";
import { createPlaylist } from "@/lib/playlist/write";
import { insertClub, insertSong, insertUser } from "./factories";
import { resetDb } from "./helpers";

describe("favoris", () => {
  beforeEach(resetDb);

  it("crée une seule playlist de favoris par compte, même demandée deux fois à la fois", async () => {
    const { id } = await insertUser();
    const [first, second] = await Promise.all([ensureFavorites(db, id), ensureFavorites(db, id)]);
    expect(second).toBe(first);
    expect(await getPlaylist(first)).toMatchObject({ isFavorites: true, ownerId: id, club: null, items: [] });
    expect(await personalPlaylistsOf(id)).toHaveLength(1);
  });

  it("la place en tête des playlists personnelles, et laisse ordinaire une playlist nommée « Favoris »", async () => {
    const { id } = await insertUser();
    const favorites = await ensureFavorites(db, id);
    const other = await createPlaylist(db, { name: "Favoris", owner: { userId: id }, createdBy: id });
    const mine = await personalPlaylistsOf(id);
    expect(mine.map((p) => [p.id, p.isFavorites])).toEqual([
      [favorites, true],
      [other, false],
    ]);
  });

  it("ajoute et retire une chanson, sans doublon ni trou dans les positions", async () => {
    const { id } = await insertUser();
    const [a, b] = [await insertSong("A"), await insertSong("B")];
    await setFavorite(db, id, a, true);
    await setFavorite(db, id, a, true);
    await setFavorite(db, id, b, true);
    const [favorites] = await personalPlaylistsOf(id);
    expect(favorites.items.map((i) => [i.songId, i.position])).toEqual([
      [a, 1],
      [b, 2],
    ]);

    await setFavorite(db, id, a, false);
    await setFavorite(db, id, a, false);
    expect((await getPlaylist(favorites.id))?.items.map((i) => [i.songId, i.position])).toEqual([[b, 1]]);
  });

  it("n'appartient jamais à un club", async () => {
    const sami = await insertUser();
    const club = await insertClub({ name: "Les Jasmins", animatorIds: [sami.id] });
    await expect(db.insert(playlists).values({ name: "Favoris", clubId: club.id, isFavorites: true })).rejects.toThrow();
    expect(await db.select().from(playlists).where(eq(playlists.isFavorites, true))).toEqual([]);
  });

  it("la migration 0013 la donne aux comptes déjà inscrits, une fois", async () => {
    const [first, second] = [await insertUser(), await insertUser()];
    const existing = await ensureFavorites(db, first.id);
    const migration = await readFile("drizzle/0013_favorites_song_merge.sql", "utf8");
    const backfill = migration.split("--> statement-breakpoint").at(-1)!;
    expect(backfill).toContain('INSERT INTO "playlists"');
    await db.execute(sql.raw(backfill));
    await db.execute(sql.raw(backfill));
    const rows = await db.select().from(playlists).where(eq(playlists.isFavorites, true));
    expect(rows.map((p) => p.ownerUserId).sort()).toEqual([first.id, second.id].sort());
    expect(rows.map((p) => p.id)).toContain(existing);
  });
});
