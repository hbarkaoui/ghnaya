// Dashboard d'admin, lot 2 : une chanson ajoutée ou modifiée par un admin est publiée en une transaction.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getAdminSong } from "@/lib/admin/songQueries";
import { publishSong } from "@/lib/admin/songs";
import { getSongById } from "@/lib/catalog/queries";
import { db } from "@/lib/db/client";
import { artists, songRevisions, songs } from "@/lib/db/schema";
import { pendingRevisionIdOf, revisionsOf } from "@/lib/moderation/queries";
import { searchSongs } from "@/lib/search/searchSongs";
import type { Song } from "@/types/catalog";
import type { ProposalPayload } from "@/types/proposal";
import { seedFixtures } from "../fixtures/seed";
import { insertRevision, insertUser, PAYLOAD } from "./factories";
import { resetDb } from "./helpers";

const NEW_LYRICS = "يا نسيم الليل سلّم\nعلى الحبايب في الدار";

const payloadOf = (song: Song): ProposalPayload => ({
  titleAr: song.titleAr,
  titleLatin: song.titleLatin,
  artists: song.artists.map(({ id, nameAr, nameLatin }) => ({ id, nameAr, nameLatin })),
  lyrics: song.lyrics,
  lyricsTranslit: song.lyricsTranslit,
  dialect: song.dialect,
});

const revisions = () => db.select().from(songRevisions);
const artistCount = () => db.$count(artists);
const songRow = async (id: string) => (await db.select().from(songs).where(eq(songs.id, id)))[0];

let admin: { id: string };
let songId: string;

beforeEach(async () => {
  await resetDb();
  songId = (await seedFixtures(db)).get("s-sidi-mansour")!;
  admin = await insertUser({ name: "Amel", globalRole: "admin" });
});

/** La chanson telle que le formulaire de modification l'a lue. */
async function read() {
  const song = await getAdminSong(db, songId);
  if (!song) throw new Error("chanson de test introuvable");
  return song;
}

const modify = async (over: Partial<ProposalPayload>, readAt?: string) => {
  const song = await read();
  return publishSong(db, {
    adminId: admin.id,
    songId,
    readAt: readAt ?? song.updatedAt,
    payload: { ...payloadOf(song), ...over },
  });
};

describe("getAdminSong", () => {
  it("lit une chanson, retirée comprise, avec son motif et l'heure de sa dernière écriture", async () => {
    await db.update(songs).set({ status: "removed", removedReason: "Ayants droit" }).where(eq(songs.id, songId));
    expect(await getAdminSong(db, songId)).toMatchObject({
      id: songId,
      titleLatin: "Sidi Mansour",
      status: "removed",
      removedReason: "Ayants droit",
      updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2} /),
      artists: [expect.objectContaining({ nameLatin: "Saber Rebai" })],
    });
  });

  it("est nul pour un identifiant mal formé, inconnu ou qui n'est pas une chaîne", async () => {
    for (const id of ["pas-un-uuid", randomUUID(), [songId] as unknown as string]) {
      expect(await getAdminSong(db, id)).toBeNull();
    }
  });
});

describe("pendingRevisionIdOf", () => {
  it("désigne la proposition en attente de cet auteur sur cette chanson", async () => {
    expect(await pendingRevisionIdOf(admin.id, songId)).toBeNull();
    const other = await insertUser();
    await insertRevision({ authorId: other.id, songId });
    expect(await pendingRevisionIdOf(admin.id, songId)).toBeNull();
    const mine = await insertRevision({ authorId: admin.id, songId });
    expect(await pendingRevisionIdOf(admin.id, songId)).toBe(mine);
  });
});

describe("publishSong", () => {
  it("publie un ajout, cherchable, tracé par une proposition approuvée par l'admin", async () => {
    const result = await publishSong(db, { adminId: admin.id, songId: null, readAt: null, payload: PAYLOAD });
    if (!result.ok) throw new Error(result.error);

    const row = await songRow(result.songId);
    expect(row).toMatchObject({ status: "published", source: "contribution", titleLatin: PAYLOAD.titleLatin });
    for (const column of [row.searchAr, row.searchLatin, row.searchKey, row.lyricsSearchAr, row.lyricsSearchKey]) {
      expect(column).not.toBe("");
    }
    expect((await searchSongs("lamouni")).items[0]?.id).toBe(result.songId);
    expect(await revisions()).toEqual([
      expect.objectContaining({ status: "approved", reviewerId: admin.id, publishedSongId: result.songId }),
    ]);
    expect(await revisionsOf(admin.id)).toEqual([expect.objectContaining({ status: "approved" })]);
  });

  it("modifie la chanson sous le même identifiant, la verrouille contre les imports, et vide la translittération", async () => {
    await db.update(songs).set({ lyricsTranslit: "a\nb", translitStatus: "auto" }).where(eq(songs.id, songId));
    const before = await songRow(songId);

    expect(await modify({ lyrics: NEW_LYRICS })).toEqual({ ok: true, songId });

    expect(await songRow(songId)).toMatchObject({
      lyrics: NEW_LYRICS,
      lyricsTranslit: null,
      translitStatus: "none",
      source: before.source,
      importLocked: true,
    });
    expect((await read()).updatedAt).not.toBe(before.updatedAt);
    expect(await revisions()).toEqual([
      expect.objectContaining({ status: "approved", songId, publishedSongId: songId, reviewerId: admin.id }),
    ]);
  });

  /** Un refus n'écrit rien : ni proposition, ni artiste, ni changement de la chanson. */
  async function nothingWritten(attempt: () => Promise<void>) {
    const state = async () => [await revisions(), await artistCount(), await db.$count(songs), await songRow(songId)];
    const before = await state();
    await attempt();
    expect(await state()).toEqual(before);
  }
  const NEW_ARTIST = { artists: [{ id: null, nameAr: null, nameLatin: "Artiste Inédit" }] };

  it("refuse une modification faite depuis une lecture dépassée", async () => {
    const { updatedAt } = await read();
    await modify({ titleLatin: "Sidi Mansour (live)" });
    await nothingWritten(async () => {
      expect(await modify(NEW_ARTIST, updatedAt)).toEqual({ ok: false, error: "changedMeanwhile" });
    });
  });

  it("n'en publie qu'une quand deux modifications de la même lecture se croisent", async () => {
    const { updatedAt } = await read();
    const results = await Promise.all([
      modify({ titleLatin: "Première" }, updatedAt),
      modify({ titleLatin: "Seconde" }, updatedAt),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: "changedMeanwhile" });
    expect(await revisions()).toHaveLength(1);
  });

  it("refuse une chanson retirée ou inconnue", async () => {
    await db.update(songs).set({ status: "removed" }).where(eq(songs.id, songId));
    await nothingWritten(async () => {
      expect(await modify(NEW_ARTIST)).toEqual({ ok: false, error: "songRemoved" });
      expect(
        await publishSong(db, { adminId: admin.id, songId: randomUUID(), readAt: "", payload: PAYLOAD }),
      ).toEqual({ ok: false, error: "songMissing" });
    });
  });

  it("refuse tant que l'admin a une proposition en attente sur la chanson", async () => {
    await insertRevision({ authorId: admin.id, songId });
    await nothingWritten(async () => {
      expect(await modify(NEW_ARTIST)).toEqual({ ok: false, error: "pendingExists" });
    });
  });

  it("ne laisse rien quand l'approbation échoue en cours de route", async () => {
    // L'artiste inédit est créé, puis le dialecte inconnu, refusé par PostgreSQL, fait échouer l'écriture de la chanson.
    const payload: ProposalPayload = { ...PAYLOAD, ...NEW_ARTIST, dialect: "inconnu" as ProposalPayload["dialect"] };
    await nothingWritten(async () => {
      // Drizzle enveloppe l'erreur de PostgreSQL : la raison est dans `cause` (22P02, valeur hors de l'énumération).
      await expect(publishSong(db, { adminId: admin.id, songId: null, readAt: null, payload })).rejects.toMatchObject({
        cause: { code: "22P02", message: expect.stringContaining('invalid input value for enum dialect: "inconnu"') },
      });
    });
    expect(await getSongById(songId)).not.toBeNull();
  });
});
