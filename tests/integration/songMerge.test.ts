// Fusion des chansons en double (spec 2026-12-05 § 1).
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { mergeArtists } from "@/lib/admin/artists";
import { allDuplicates, duplicateCount, songsToCompare } from "@/lib/admin/duplicates";
import type { Actor } from "@/lib/admin/events";
import { mergeSongs } from "@/lib/admin/songMerge";
import { bulkSongs, restoreSongByAdmin } from "@/lib/admin/songs";
import { upsertArtist } from "@/lib/catalog/artists";
import { mergedTargetOf } from "@/lib/catalog/queries";
import { db } from "@/lib/db/client";
import { adminEvents, playlistItems, playlists, songs } from "@/lib/db/schema";
import { restoreSong } from "@/lib/moderation/reportWrite";
import { ensureFavorites } from "@/lib/playlist/favorites";
import { createPlaylist } from "@/lib/playlist/write";
import { importSong, insertReport, insertRevision, insertUser, upsertImport } from "./factories";
import { resetDb } from "./helpers";

let actorId: string;
let actor: Actor;

beforeEach(async () => {
  await resetDb();
  actorId = (await insertUser({ globalRole: "admin" })).id;
  actor = { via: "dashboard", actorId };
});

/** Deux artistes qui n'en font qu'un : leurs chansons de même titre deviennent des doublons probables. */
async function duplicates(titles = ["Sidi Mansour"], names = ["Saber Al Robaii", "Saber Rebai"], lyrics?: string[]) {
  const a = await upsertArtist(db, { nameLatin: names[0] });
  const b = await upsertArtist(db, { nameLatin: names[1] });
  const pairs: [string, string][] = [];
  for (const title of titles)
    pairs.push([await importSong([a], title, lyrics?.[0]), await importSong([b], title, lyrics?.[1])]);
  const merged = await mergeArtists(db, actor, { keepId: a.id, mergedId: b.id });
  if (!merged.ok) throw new Error(merged.error);
  return { artist: a, other: b, pairs };
}

const songRow = async (id: string) => (await db.select().from(songs).where(eq(songs.id, id)))[0];
const itemsOf = async (playlistId: string) =>
  (await db.select().from(playlistItems).where(eq(playlistItems.playlistId, playlistId)).orderBy(playlistItems.position)).map(
    ({ position, songId, note }) => ({ position, songId, note }),
  );

async function playlistWith(...entries: [songId: string, note: string | null][]) {
  const owner = await insertUser();
  const id = await createPlaylist(db, { name: "Soirée", owner: { userId: owner.id }, createdBy: owner.id });
  await db.insert(playlistItems).values(entries.map(([songId, note], i) => ({ playlistId: id, songId, position: i + 1, note })));
  return id;
}

describe("allDuplicates", () => {
  it("liste les groupes de tous les artistes, par nom d'artiste", async () => {
    const second = await duplicates(["Nassam Alayna"], ["Zied Gharsa", "Ziad Gharsa"]);
    const first = await duplicates(["Sidi Mansour", "Barra"]);

    const res = await allDuplicates(db, 1);

    expect(res).toMatchObject({ total: 3, lastPage: 1 });
    expect(res.groups.map((g) => [g.artist.nameLatin, g.songs.map((s) => s.titleLatin)])).toEqual([
      ["Saber Al Robaii", ["Barra", "Barra"]],
      ["Saber Al Robaii", ["Sidi Mansour", "Sidi Mansour"]],
      ["Zied Gharsa", ["Nassam Alayna", "Nassam Alayna"]],
    ]);
    expect(res.groups[0].songs.map((s) => s.id).sort()).toEqual([...first.pairs[1]].sort());
    expect(res.groups[2].artist.id).toBe(second.artist.id);
    expect(await duplicateCount(db)).toBe(3);
  });

  it("est vide sans doublon, et au-delà de la dernière page", async () => {
    expect(await allDuplicates(db, 1)).toEqual({ groups: [], total: 0, lastPage: 1 });
    await duplicates();
    expect(await allDuplicates(db, 2)).toEqual({ groups: [], total: 1, lastPage: 1 });
  });
});

describe("songsToCompare", () => {
  it("donne les versions d'un groupe avec paroles, nombre de lignes et de playlists", async () => {
    const { artist, pairs } = await duplicates(["Sidi Mansour"], undefined, ["سطر\n\nسطر", "سطر\nسطر\nسطر"]);
    const [kept, other] = pairs[0];
    await playlistWith([other, null]);

    const res = await songsToCompare(db, [kept, other]);

    expect(res?.artist).toMatchObject({ id: artist.id, nameLatin: "Saber Al Robaii" });
    expect(res?.songs.map((s) => [s.id, s.lyrics, s.lineCount, s.playlistCount, s.dialect])).toEqual([
      [kept, "سطر\n\nسطر", 2, 0, "tn"],
      [other, "سطر\nسطر\nسطر", 3, 1, "tn"],
    ]);
  });

  it("refuse ce qui n'est pas un groupe : une seule chanson, une autre chanson, une retirée, un identifiant mal formé", async () => {
    const { pairs } = await duplicates(["Sidi Mansour", "Barra"]);
    const [[kept, other], [stranger]] = pairs;
    expect(await songsToCompare(db, [kept])).toBeNull();
    expect(await songsToCompare(db, [kept, kept])).toBeNull();
    expect(await songsToCompare(db, [kept, stranger])).toBeNull();
    expect(await songsToCompare(db, [kept, "abc"])).toBeNull();
    await db.update(songs).set({ status: "removed" }).where(eq(songs.id, other));
    expect(await songsToCompare(db, [kept, other])).toBeNull();
  });
});

describe("mergeSongs", () => {
  it("garde une version, retire l'autre et y mène, et journalise", async () => {
    const { pairs } = await duplicates(["Sidi Mansour"], undefined, ["الأولى\nسطر", "الثانية\nسطر"]);
    const [kept, other] = pairs[0];
    const reportId = await insertReport({ songId: other });

    expect(await mergeSongs(db, actor, kept, [other])).toBe("merged");

    expect(await songRow(kept)).toMatchObject({ status: "published", lyrics: "الأولى\nسطر", importLocked: true, mergedIntoId: null });
    expect(await songRow(other)).toMatchObject({
      status: "removed",
      removedReason: "Fusionnée avec « Sidi Mansour »",
      removedByBulk: false,
      importLocked: true,
      mergedIntoId: kept,
    });
    expect(await mergedTargetOf(other)).toBe(kept);
    expect(await mergedTargetOf(kept)).toBeNull();
    expect(await duplicateCount(db)).toBe(0);
    const [line] = await db.select().from(adminEvents).where(eq(adminEvents.action, "songs_merged"));
    expect(line).toMatchObject({ actorId, targetType: "song", targetId: kept, details: { count: 1, songIds: [other], playlists: 0 } });
    expect(reportId).toBeTruthy();
  });

  it("complète le titre manquant, et la translittération seulement à paroles identiques", async () => {
    const { pairs } = await duplicates(["Sidi Mansour", "Barra"]);
    const [[kept, other], [kept2, other2]] = pairs;
    await db.update(songs).set({ titleAr: "سيدي منصور", lyricsTranslit: "star", translitStatus: "auto" }).where(eq(songs.id, other));
    await db.update(songs).set({ lyrics: "أخرى", lyricsTranslit: "okhra", translitStatus: "auto" }).where(eq(songs.id, other2));
    const before = await songRow(kept);

    await mergeSongs(db, actor, kept, [other]);
    await mergeSongs(db, actor, kept2, [other2]);

    const row = await songRow(kept);
    expect(row).toMatchObject({ titleAr: "سيدي منصور", titleLatin: "Sidi Mansour", lyricsTranslit: "star", translitStatus: "auto" });
    expect(row.searchAr).toContain("منصور");
    expect(row.dedupeKey).toBe(before.dedupeKey);
    expect(await songRow(kept2)).toMatchObject({ lyricsTranslit: null, translitStatus: "none" });
  });

  it("met la version gardée à la place de l'autre dans les playlists, favoris compris, sans perdre les notes", async () => {
    const { pairs } = await duplicates(["Sidi Mansour", "Barra"]);
    const [[kept, other], [x]] = pairs;
    const replaced = await playlistWith([x, null], [other, "en ré"]);
    const both = await playlistWith([other, "deux couplets"], [x, "x"], [kept, "en ré"]);
    const same = await playlistWith([kept, "en ré"], [other, "en ré"]);
    const untouched = await playlistWith([x, null]);
    const fan = await insertUser();
    const favorites = await ensureFavorites(db, fan.id);
    await db.insert(playlistItems).values({ playlistId: favorites, songId: other, position: 1 });
    const [{ updatedAt }] = await db.select().from(playlists).where(eq(playlists.id, replaced));

    await mergeSongs(db, actor, kept, [other]);

    expect(await itemsOf(replaced)).toEqual([
      { position: 1, songId: x, note: null },
      { position: 2, songId: kept, note: "en ré" },
    ]);
    expect(await itemsOf(both)).toEqual([
      { position: 1, songId: x, note: "x" },
      { position: 2, songId: kept, note: "en ré · deux couplets" },
    ]);
    expect(await itemsOf(same)).toEqual([{ position: 1, songId: kept, note: "en ré" }]);
    expect(await itemsOf(untouched)).toEqual([{ position: 1, songId: x, note: null }]);
    expect(await itemsOf(favorites)).toEqual([{ position: 1, songId: kept, note: null }]);
    // La fusion n'est pas une modification de l'utilisateur : l'ordre de ses playlists ne change pas.
    expect((await db.select().from(playlists).where(eq(playlists.id, replaced)))[0].updatedAt).toEqual(updatedAt);
    const [line] = await db.select().from(adminEvents).where(eq(adminEvents.action, "songs_merged"));
    expect(line.details).toMatchObject({ playlists: 4 });
  });

  it("refuse sans rien changer : autre groupe, version gardée parmi les retirées, chanson inconnue, proposition en attente", async () => {
    const { pairs } = await duplicates(["Sidi Mansour", "Barra"]);
    const [[kept, other], [stranger]] = pairs;
    expect(await mergeSongs(db, actor, kept, [stranger])).toBe("notDuplicates");
    expect(await mergeSongs(db, actor, kept, [kept])).toBe("notDuplicates");
    expect(await mergeSongs(db, actor, kept, [])).toBe("notDuplicates");
    expect(await mergeSongs(db, actor, kept, ["abc"])).toBe("notFound");
    expect(await mergeSongs(db, actor, kept, ["00000000-0000-4000-8000-000000000000"])).toBe("notFound");
    await insertRevision({ authorId: actorId, songId: other });
    const before = await songRow(kept);
    expect(await mergeSongs(db, actor, kept, [other])).toBe("pendingProposal");

    expect(await songRow(other)).toMatchObject({ status: "published", mergedIntoId: null });
    expect(await songRow(kept)).toEqual(before);
    expect(await db.select().from(adminEvents).where(eq(adminEvents.action, "songs_merged"))).toEqual([]);
  });

  it("une proposition en attente sur la version gardée n'empêche rien", async () => {
    const { pairs } = await duplicates();
    const [kept, other] = pairs[0];
    await insertRevision({ authorId: actorId, songId: kept });
    expect(await mergeSongs(db, actor, kept, [other])).toBe("merged");
  });

  it("un import ultérieur ne ressuscite ni n'écrase aucune des deux versions", async () => {
    const { artist, pairs } = await duplicates();
    const [kept, other] = pairs[0];
    await mergeSongs(db, actor, kept, [other]);
    await upsertImport([artist], "Sidi Mansour", "نصّ جديد");
    expect((await songRow(kept)).lyrics).toBe("سطر\nسطر");
    expect((await songRow(other)).status).toBe("removed");
  });

  it("une fusion de plus fait suivre les anciennes adresses", async () => {
    const a = await upsertArtist(db, { nameLatin: "Un" });
    const b = await upsertArtist(db, { nameLatin: "Deux" });
    const c = await upsertArtist(db, { nameLatin: "Trois" });
    const ids = [await importSong([a], "Barra"), await importSong([b], "Barra"), await importSong([c], "Barra")];
    await mergeArtists(db, actor, { keepId: a.id, mergedId: b.id });
    await mergeArtists(db, actor, { keepId: a.id, mergedId: c.id });

    await mergeSongs(db, actor, ids[1], [ids[2]]);
    await mergeSongs(db, actor, ids[0], [ids[1]]);

    expect(await mergedTargetOf(ids[2])).toBe(ids[0]);
    expect(await mergedTargetOf(ids[1])).toBe(ids[0]);
  });

  it.each([
    ["depuis la chanson", (id: string) => restoreSongByAdmin(db, actor, id)],
    ["depuis un signalement", (id: string) => restoreSong(db, id)],
    ["en lot", (id: string) => bulkSongs(db, actor, { action: "restore", ids: [id] })],
  ])("rétablir %s efface le renvoi, et les playlists gardent la version gardée", async (_, restore) => {
    const { pairs } = await duplicates();
    const [kept, other] = pairs[0];
    const playlist = await playlistWith([other, null]);
    await mergeSongs(db, actor, kept, [other]);

    await restore(other);

    expect(await songRow(other)).toMatchObject({ status: "published", mergedIntoId: null });
    expect(await itemsOf(playlist)).toEqual([{ position: 1, songId: kept, note: null }]);
  });

  it("n'envoie nulle part une adresse dont la version gardée a été retirée depuis", async () => {
    const { pairs } = await duplicates();
    const [kept, other] = pairs[0];
    await mergeSongs(db, actor, kept, [other]);
    await db.update(songs).set({ status: "removed" }).where(eq(songs.id, kept));
    expect(await mergedTargetOf(other)).toBeNull();
    expect(await mergedTargetOf("abc")).toBeNull();
  });
});
