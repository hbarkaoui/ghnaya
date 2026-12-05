// Dashboard d'admin, lot 3 : fusionner l'artiste B dans A (spec 2026-12-04 § 6.3 et § 6.4).
import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { addArtistAlias, mergeArtists, renameArtist } from "@/lib/admin/artists";
import { type Actor, listAdminEvents } from "@/lib/admin/events";
import { redirectTargetOf } from "@/lib/catalog/artistRedirects";
import { upsertArtist } from "@/lib/catalog/artists";
import { getSongById } from "@/lib/catalog/queries";
import { songDedupeKey } from "@/lib/catalog/songs";
import { db } from "@/lib/db/client";
import { adminEvents, artistRedirects, artists, songArtists, songRevisions, songs } from "@/lib/db/schema";
import { approveRevision } from "@/lib/moderation/revisionWrite";
import { searchSongs } from "@/lib/search/searchSongs";
import type { ProposalPayload, ProposedArtist } from "@/types/proposal";
import { importSong, insertRevision, insertUser, PAYLOAD, upsertImport } from "./factories";
import { resetDb } from "./helpers";

let actorId: string;
let actor: Actor;

beforeEach(async () => {
  await resetDb();
  actorId = (await insertUser({ globalRole: "admin" })).id;
  actor = { via: "dashboard", actorId };
});

const artistRows = () => db.select().from(artists).orderBy(artists.id);
const artistRow = async (id: string) => (await db.select().from(artists).where(eq(artists.id, id)))[0];
const songRows = () => db.select().from(songs).orderBy(songs.id);
const songRow = async (id: string) => (await db.select().from(songs).where(eq(songs.id, id)))[0];
const credits = (songId: string) =>
  db
    .select({ artistId: songArtists.artistId, role: songArtists.role, position: songArtists.position })
    .from(songArtists)
    .where(eq(songArtists.songId, songId))
    .orderBy(asc(songArtists.position));
/** Triées ici : le classement de la base mêle l'arabe et le latin selon sa locale. */
const redirects = async () =>
  (await db.select().from(artistRedirects)).sort((a, b) => (a.identityKey < b.identityKey ? -1 : 1));
const payloadOf = async (id: string) =>
  (await db.select().from(songRevisions).where(eq(songRevisions.id, id)))[0].payload;
const snapshot = async () => ({
  artists: await artistRows(),
  songs: await songRows(),
  credits: await db.select().from(songArtists).orderBy(songArtists.songId, songArtists.artistId),
  redirects: await redirects(),
  revisions: await db.select().from(songRevisions).orderBy(songRevisions.id),
  journal: await db.select().from(adminEvents),
});

const KEEP = { nameAr: "صابر الرباعي", nameLatin: "Saber Al Robaii" };
const MERGED = { nameAr: "صابر رباعي", nameLatin: "Saber Rebai" };

const pair = async () => ({
  a: await upsertArtist(db, { ...KEEP, aliases: ["Saber"] }),
  b: await upsertArtist(db, { ...MERGED, aliases: ["Saber", "Rebai"] }),
});

const merge = async (keepId: string, mergedId: string) => {
  const result = await mergeArtists(db, actor, { keepId, mergedId });
  if (!result.ok) throw new Error(result.error);
  return result;
};

describe("mergeArtists", () => {
  it("déplace les chansons (retirées comprises), reprend noms et alias, supprime B, redirige et journalise", async () => {
    const { a, b } = await pair();
    const own = await importSong([a], "Propre");
    const first = await importSong([b], "Sidi Mansour");
    const second = await importSong([b], "Ala Nar");
    await db.update(songs).set({ status: "removed" }).where(eq(songs.id, second));
    const before = await songRow(first);
    const ownBefore = await songRow(own);

    const result = await merge(a.id, b.id);

    expect(result.songIds).toEqual([first, second].sort());
    expect(result.collisions).toEqual([]);
    expect(await artistRows()).toHaveLength(1);
    const kept = await artistRow(a.id);
    expect(kept).toMatchObject({ ...KEEP, identityKey: "saber al robaii" });
    expect(kept.aliases).toEqual(["Saber", "صابر رباعي", "Saber Rebai", "Rebai"]);
    expect(kept.searchLatin).toContain("saber rebai");
    expect(await redirects()).toEqual([
      { identityKey: "saber rebai", artistId: a.id, oldArtistId: b.id },
      { identityKey: "صابر رباعي", artistId: a.id, oldArtistId: b.id },
    ]);
    expect(await redirectTargetOf(db, b.id)).toBe(a.id);
    expect(await credits(first)).toEqual([{ artistId: a.id, role: "main", position: 0 }]);
    const after = await songRow(first);
    expect(after.dedupeKey).toBe(songDedupeKey("saber al robaii", "Sidi Mansour"));
    expect(after.searchLatin).toContain("saber al robaii");
    expect(after.searchLatin).toContain("saber rebai");
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    expect((await songRow(second)).dedupeKey).toBe(songDedupeKey("saber al robaii", "Ala Nar"));
    const ownAfter = await songRow(own);
    expect(ownAfter.dedupeKey).toBe(ownBefore.dedupeKey);
    expect(ownAfter.updatedAt.getTime()).toBeGreaterThan(ownBefore.updatedAt.getTime());
    expect((await searchSongs("saber rebai", { inLyrics: false })).items.map((s) => s.id)).toContain(first);
    expect((await listAdminEvents(db, { targetType: "artist", page: 1 })).items).toMatchObject([
      {
        action: "artists_merged",
        targetId: a.id,
        targetName: KEEP.nameAr,
        details: { mergedId: b.id, mergedName: "Saber Rebai", count: 2, songIds: result.songIds, collisions: [] },
      },
    ]);
    expect((await db.select().from(adminEvents))[0].actorId).toBe(actorId);
  });

  it("une chanson que A avait déjà se trouve par le nom de B, sans compter comme déplacée", async () => {
    const { a, b } = await pair();
    const own = await importSong([a], "Propre");
    const found = async () => (await searchSongs("صابر رباعي", { inLyrics: false })).items.map((s) => s.id);
    expect((await searchSongs("rebai", { inLyrics: false })).items).toEqual([]);

    expect((await merge(a.id, b.id)).songIds).toEqual([]);

    expect((await searchSongs("rebai", { inLyrics: false })).items.map((s) => s.id)).toEqual([own]);
    expect(await found()).toEqual([own]);
    expect((await songRow(own)).searchLatin).toContain("saber rebai");
  });

  it("un import sous le nom de B, latin puis arabe seul, arrive sur A", async () => {
    const { a, b } = await pair();
    await importSong([b], "Sidi Mansour");
    await merge(a.id, b.id);

    for (const names of [{ nameLatin: "Saber Rebai" }, { nameAr: "صابر رباعي" }]) {
      const artist = await upsertArtist(db, names);
      expect(artist.id).toBe(a.id);
      expect((await upsertImport([artist], "Sidi Mansour")).outcome).toBe("updated");
    }
    expect(await artistRows()).toHaveLength(1);
    expect(await songRows()).toHaveLength(1);
  });

  it.each([
    ["A invité et B principal", true],
    ["A principal et B invité", false],
  ])("chanson citant les deux (%s) : une seule ligne, principale, en tête", async (_name, bFirst) => {
    const { a, b } = await pair();
    const c = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    const songId = await importSong(bFirst ? [b, c, a] : [a, c, b], "Duo");

    expect((await merge(a.id, b.id)).songIds).toEqual([songId]);

    expect(await credits(songId)).toEqual([
      { artistId: a.id, role: "main", position: 0 },
      { artistId: c.id, role: "feat", position: 1 },
    ]);
    expect((await songRow(songId)).dedupeKey).toBe(songDedupeKey("saber al robaii", "Duo"));
  });

  it("laisse le principal et sa clé à une chanson qui invitait B", async () => {
    const { a, b } = await pair();
    const c = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    const songId = await importSong([c, b], "Invité");
    await merge(a.id, b.id);
    expect(await credits(songId)).toEqual([
      { artistId: c.id, role: "main", position: 0 },
      { artistId: a.id, role: "feat", position: 1 },
    ]);
    expect((await songRow(songId)).dedupeKey).toBe(songDedupeKey("hedi jouini", "Invité"));
  });

  it("collision de titres : ancienne clé gardée, les deux verrouillées et listée ; un import n'écrase aucune", async () => {
    const { a, b } = await pair();
    const kept = await importSong([a], "Sidi Mansour", "سطر النسخة أ");
    const moved = await importSong([b], "Sidi Mansour", "سطر النسخة ب");

    expect(await merge(a.id, b.id)).toMatchObject({ songIds: [moved], collisions: [moved] });

    expect(await songRow(moved)).toMatchObject({
      dedupeKey: songDedupeKey("saber rebai", "Sidi Mansour"),
      importLocked: true,
      lyrics: "سطر النسخة ب",
    });
    expect(await songRow(kept)).toMatchObject({
      dedupeKey: songDedupeKey("saber al robaii", "Sidi Mansour"),
      importLocked: true,
    });
    expect(await credits(moved)).toEqual([{ artistId: a.id, role: "main", position: 0 }]);
    expect((await db.select().from(adminEvents))[0].details).toMatchObject({ collisions: [moved] });

    const artist = await upsertArtist(db, { nameLatin: "Saber Rebai" });
    expect(await upsertImport([artist], "Sidi Mansour", "سطر جديد من الاستيراد")).toEqual({ id: kept, outcome: "locked" });
    expect((await songRows()).map((s) => s.lyrics).sort()).toEqual(["سطر النسخة أ", "سطر النسخة ب"].sort());
  });

  it("ne compte pas de collision entre contributions", async () => {
    const { a, b } = await pair();
    await importSong([a], "Sidi Mansour");
    const moved = await importSong([b], "Sidi Mansour", "سطر");
    await db.update(songs).set({ source: "contribution" });
    expect((await merge(a.id, b.id)).collisions).toEqual([]);
    expect(await songRow(moved)).toMatchObject({
      dedupeKey: songDedupeKey("saber al robaii", "Sidi Mansour"),
      importLocked: false,
    });
  });

  it("les propositions en attente qui citent B citent A, une seule fois ; les autres ne changent pas", async () => {
    const { a, b } = await pair();
    const c = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    const cite = (id: string, nameLatin: string): ProposedArtist => ({ id, nameAr: null, nameLatin });
    const asA: ProposedArtist = { id: a.id, ...KEEP };
    const insert = async (list: ProposedArtist[]) =>
      insertRevision({ authorId: (await insertUser()).id, payload: { ...PAYLOAD, artists: list } });
    const onlyB = await insert([cite(c.id, "Hedi Jouini"), cite(b.id, "Saber Rebai"), { id: null, nameAr: null, nameLatin: "N" }]);
    const both = await insert([cite(b.id, "Saber Rebai"), cite(c.id, "Hedi Jouini"), asA]);
    const reviewed = await insert([cite(b.id, "Saber Rebai")]);
    const reviewer = await insertUser({ globalRole: "moderator" });
    await db
      .update(songRevisions)
      .set({ status: "rejected", reviewNote: "Non.", reviewerId: reviewer.id, reviewedAt: new Date() })
      .where(eq(songRevisions.id, reviewed));

    await merge(a.id, b.id);

    expect((await payloadOf(onlyB)).artists).toEqual([
      cite(c.id, "Hedi Jouini"),
      asA,
      { id: null, nameAr: null, nameLatin: "N" },
    ]);
    expect(await payloadOf(both)).toEqual({ ...PAYLOAD, artists: [asA, cite(c.id, "Hedi Jouini")] } satisfies ProposalPayload);
    expect((await payloadOf(reviewed)).artists).toEqual([cite(b.id, "Saber Rebai")]);

    const approved = await approveRevision(db, { revisionId: both, reviewerId: reviewer.id, note: null });
    if (!approved.ok) throw new Error(approved.error);
    expect((await getSongById(approved.songId))!.artists.map((x) => x.id)).toEqual([a.id, c.id]);
    expect(await artistRows()).toHaveLength(2);
  });

  it("fusions en chaîne : D dans B puis B dans A, tout mène à A", async () => {
    const { a, b } = await pair();
    const d = await upsertArtist(db, { nameLatin: "Sabeur" });
    await addArtistAlias(db, actor, b.id, "El Amir");
    const songId = await importSong([d], "Chanson de D");

    await merge(b.id, d.id);
    await merge(a.id, b.id);

    expect(await redirectTargetOf(db, d.id)).toBe(a.id);
    expect(await redirectTargetOf(db, b.id)).toBe(a.id);
    expect(await redirects()).toEqual(
      expect.arrayContaining([
        { identityKey: "sabeur", artistId: a.id, oldArtistId: d.id },
        { identityKey: "el amir", artistId: a.id, oldArtistId: b.id },
        { identityKey: "saber rebai", artistId: a.id, oldArtistId: b.id },
      ]),
    );
    for (const nameLatin of ["Sabeur", "Saber Rebai", "El Amir", "Saber Al Robaii"]) {
      expect((await upsertArtist(db, { nameLatin })).id).toBe(a.id);
    }
    expect(await artistRows()).toHaveLength(1);
    expect(await credits(songId)).toEqual([{ artistId: a.id, role: "main", position: 0 }]);
  });

  it("renommer ensuite A du nom de B garde l'adresse de B", async () => {
    const a = await upsertArtist(db, { nameLatin: "Saber Al Robaii" });
    const b = await upsertArtist(db, { nameLatin: "Saber Rebai" });
    await merge(a.id, b.id);
    expect(await renameArtist(db, actor, a.id, { nameAr: null, nameLatin: "Saber Rebai" })).toMatchObject({ ok: true });
    expect(await redirectTargetOf(db, b.id)).toBe(a.id);
    expect(await redirects()).toEqual([{ identityKey: "saber al robaii", artistId: a.id, oldArtistId: b.id }]);
  });

  it("un journal refusé annule tout", async () => {
    const { a, b } = await pair();
    await importSong([a], "Sidi Mansour");
    await importSong([b, a], "Sidi Mansour", "سطر");
    await insertRevision({
      authorId: (await insertUser()).id,
      payload: { ...PAYLOAD, artists: [{ id: b.id, ...MERGED }] },
    });
    const before = await snapshot();
    await expect(mergeArtists(db, { via: "dashboard", actorId: randomUUID() }, { keepId: a.id, mergedId: b.id })).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });

  it("refuse de fusionner un artiste avec lui-même, même écrit en majuscules", async () => {
    const { a } = await pair();
    await importSong([a], "Sidi Mansour");
    const before = await snapshot();
    for (const mergedId of [a.id, a.id.toUpperCase()]) {
      expect(await mergeArtists(db, actor, { keepId: a.id, mergedId })).toEqual({ ok: false, error: "same" });
    }
    expect(await snapshot()).toEqual(before);
  });

  it("refuse un artiste inconnu ou mal formé, sans rien écrire", async () => {
    const { a } = await pair();
    const before = await snapshot();
    for (const other of [randomUUID(), "pas-un-uuid"]) {
      expect(await mergeArtists(db, actor, { keepId: a.id, mergedId: other })).toEqual({ ok: false, error: "notFound" });
      expect(await mergeArtists(db, actor, { keepId: other, mergedId: a.id })).toEqual({ ok: false, error: "notFound" });
    }
    expect(await snapshot()).toEqual(before);
  });
});
