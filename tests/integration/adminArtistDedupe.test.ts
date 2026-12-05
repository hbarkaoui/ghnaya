// Dashboard d'admin, lot 3 : clés de dédoublonnage après un renommage ou une fusion (spec 2026-12-04 § 6.4). Seule
// la part artiste change : la part titre reste celle de l'import, même quand un admin a corrigé le titre.
import { and, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { mergeArtists, renameArtist } from "@/lib/admin/artists";
import type { Actor } from "@/lib/admin/events";
import { publishSong } from "@/lib/admin/songs";
import { upsertArtist } from "@/lib/catalog/artists";
import { songDedupeKey } from "@/lib/catalog/songs";
import { db } from "@/lib/db/client";
import { adminEvents, artists, songArtists, songs } from "@/lib/db/schema";
import { buildAliasIndex } from "../../scripts/import/artistAliases";
import { runLrclibImport } from "../../scripts/import/runLrclibImport";
import { runPublicDomainImport } from "../../scripts/import/runPublicDomainImport";
import { importSong, insertUser, PAYLOAD } from "./factories";
import { resetDb } from "./helpers";

let actorId: string;
let actor: Actor;

beforeEach(async () => {
  await resetDb();
  actorId = (await insertUser({ globalRole: "admin" })).id;
  actor = { via: "dashboard", actorId };
});

const songRows = () => db.select().from(songs);
const songRow = async (id: string) => (await db.select().from(songs).where(eq(songs.id, id)))[0];
const rename = (artistId: string, nameLatin: string) => renameArtist(db, actor, artistId, { nameAr: null, nameLatin });

/** L'admin corrige la seule chanson de la base, au titre et à l'artiste donnés : sa clé reste celle de l'import. */
async function correct(titleLatin: string, artist: { id: string | null; nameLatin: string }) {
  const [song] = await songRows();
  const [{ readAt }] = (await db.execute<{ readAt: string }>(sql`SELECT updated_at::text AS "readAt" FROM songs`)).rows;
  const result = await publishSong(db, {
    adminId: actorId,
    songId: song.id,
    readAt,
    payload: {
      ...PAYLOAD,
      titleAr: null,
      titleLatin,
      artists: [{ nameAr: null, ...artist }],
    },
  });
  if (!result.ok) throw new Error(result.error);
}

/** Corrige le titre et renvoie l'artiste de la chanson. */
async function correctTitle() {
  const [artist] = await db.select().from(artists);
  await correct("Titre Corrige", { id: artist.id, nameLatin: "Saber" });
  return artist.id;
}

/** Remplace l'artiste de la chanson, qui ne cite plus le premier, et renvoie celui-ci. */
async function replaceArtist() {
  const [artist] = await db.select().from(artists);
  await correct("Ancien Titre", { id: null, nameLatin: "Hedi Jouini" });
  return artist.id;
}

const PD_FILE = {
  path: "test.yaml",
  content: `
- key: nouba-test
  title_latin: Ancien Titre
  artists: [{ name_latin: Saber }]
  lyricist: تراث
  traditional: true
  dialect: tn
  lyrics: |
    سطر أول من النوبة
    سطر ثاني من النوبة
`,
};
const importPublicDomain = () =>
  runPublicDomainImport({ db, files: [PD_FILE], currentYear: 2026, dryRun: false });

const CHANGES = [
  ["un renommage", async (artistId: string) => void (await rename(artistId, "Zied"))],
  [
    "une fusion",
    async (artistId: string) => {
      const keep = await upsertArtist(db, { nameLatin: "Zied" });
      await mergeArtists(db, actor, { keepId: keep.id, mergedId: artistId });
    },
  ],
] as const;

describe.each(CHANGES)("titre corrigé puis %s", (_name, change) => {
  it("le réimport du domaine public n'échoue pas, ne duplique rien et laisse la correction", async () => {
    await importPublicDomain();
    await change(await correctTitle());
    const [corrected] = await songRows();
    expect(corrected).toMatchObject({ titleLatin: "Titre Corrige", dedupeKey: songDedupeKey("zied", "Ancien Titre") });

    expect(await importPublicDomain()).toMatchObject({ inserted: 0, updated: 0, locked: 1 });
    expect(await songRows()).toEqual([corrected]);
  });

  it("le réimport LRCLIB, de la même piste ou d'une autre du même titre, ne fait ni erreur ni doublon", async () => {
    const run = (id: number) =>
      runLrclibImport({
        db,
        tracks: [{ id, name: "Ancien Titre", artistName: "Saber", plainLyrics: "سطر تجريبي أول\nسطر تجريبي ثاني" }],
        aliases: buildAliasIndex(""),
        dryRun: false,
      });
    expect(await run(1)).toMatchObject({ inserted: 1 });
    await change(await correctTitle());
    const [corrected] = await songRows();

    for (const id of [1, 2]) expect(await run(id)).toMatchObject({ inserted: 0, updated: 0, locked: 1, errors: 0 });
    expect(await songRows()).toEqual([corrected]);
  });
});

describe.each(CHANGES)("artiste remplacé par un admin puis %s", (_name, change) => {
  it("la clé suit quand même : le réimport n'échoue pas et ne duplique rien, la chanson ne compte pas", async () => {
    await importPublicDomain();
    await change(await replaceArtist());
    const [corrected] = await songRows();
    expect(corrected.dedupeKey).toBe(songDedupeKey("zied", "Ancien Titre"));

    expect(await importPublicDomain()).toMatchObject({ inserted: 0, updated: 0, locked: 1 });
    expect(await songRows()).toEqual([corrected]);
    const [event] = await db.select().from(adminEvents);
    expect(event.details).toMatchObject({ count: 0, collisions: [] });
    if (event.action === "artists_merged") expect(event.details.songIds).toEqual([]);
  });
});

describe("chanson qui ne cite plus l'artiste", () => {
  /** Une chanson de Saber Rebai confiée depuis à un autre artiste, sa clé inchangée. */
  async function reassigned(title: string) {
    const artist = await upsertArtist(db, { nameLatin: "Saber Rebai" });
    const other = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    const songId = await importSong([artist], title);
    await db.update(songArtists).set({ artistId: other.id }).where(eq(songArtists.songId, songId));
    return { artist, songId };
  }

  it("dont la nouvelle clé est prise : ancienne clé gardée, les deux verrouillées et listées", async () => {
    const { artist, songId } = await reassigned("Sidi Mansour");
    const holder = await importSong([await upsertArtist(db, { nameLatin: "Autre" })], "Ailleurs");
    const wanted = songDedupeKey("zied gharsa", "Sidi Mansour");
    await db.update(songs).set({ dedupeKey: wanted }).where(eq(songs.id, holder));

    expect(await rename(artist.id, "Zied Gharsa")).toEqual({ ok: true, collisions: [songId] });

    expect(await songRow(songId)).toMatchObject({
      dedupeKey: songDedupeKey("saber rebai", "Sidi Mansour"),
      importLocked: true,
    });
    expect(await songRow(holder)).toMatchObject({ dedupeKey: wanted, importLocked: true });
  });

  it("laisse une contribution, et ne touche à rien quand la clé d'identité ne change pas", async () => {
    const { artist, songId } = await reassigned("Sidi Mansour");
    const before = await songRow(songId);
    await rename(artist.id, "SABER REBAI");
    expect(await songRow(songId)).toEqual(before);

    await db.update(songs).set({ source: "contribution" }).where(eq(songs.id, songId));
    const contribution = await songRow(songId);
    await rename(artist.id, "Zied Gharsa");
    expect(await songRow(songId)).toEqual(contribution);
  });
});

describe("part artiste de la clé", () => {
  const OLD = "Saber Rebai";

  it("laisse une clé dérivée d'un autre artiste, même quand l'artiste renommé est le principal", async () => {
    const artist = await upsertArtist(db, { nameLatin: OLD });
    const foreign = await importSong([artist], "Sidi Mansour");
    const longer = await importSong([artist], "Ala Nar");
    await db.update(songs).set({ dedupeKey: "hedi jouini|sdmnsr" }).where(eq(songs.id, foreign));
    await db.update(songs).set({ dedupeKey: "saber rebai trio|lnr" }).where(eq(songs.id, longer));

    await rename(artist.id, "Zied Gharsa");

    expect((await songRow(foreign)).dedupeKey).toBe("hedi jouini|sdmnsr");
    expect((await songRow(longer)).dedupeKey).toBe("saber rebai trio|lnr");
    expect((await songRow(foreign)).searchLatin).toContain("zied gharsa");
  });

  it("change celle d'une chanson dont un admin a réordonné les artistes", async () => {
    const artist = await upsertArtist(db, { nameLatin: OLD });
    const other = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    const songId = await importSong([artist, other], "Duo");
    for (const [artistId, position] of [[other.id, 0], [artist.id, 1]] as const) {
      await db
        .update(songArtists)
        .set({ position })
        .where(and(eq(songArtists.songId, songId), eq(songArtists.artistId, artistId)));
    }

    await rename(artist.id, "Zied Gharsa");

    expect((await songRow(songId)).dedupeKey).toBe(songDedupeKey("zied gharsa", "Duo"));
  });

  it("après une fusion, change aussi celle d'une chanson où un admin avait déjà remplacé B par A", async () => {
    const a = await upsertArtist(db, { nameLatin: "Saber Al Robaii" });
    const b = await upsertArtist(db, { nameLatin: OLD });
    const songId = await importSong([b], "Sidi Mansour");
    await db.update(songArtists).set({ artistId: a.id }).where(eq(songArtists.songId, songId));

    expect(await mergeArtists(db, actor, { keepId: a.id, mergedId: b.id })).toEqual({
      ok: true,
      songIds: [],
      collisions: [],
    });
    expect((await songRow(songId)).dedupeKey).toBe(songDedupeKey("saber al robaii", "Sidi Mansour"));
  });
});
