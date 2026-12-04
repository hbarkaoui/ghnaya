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
import { artists, songArtists, songs } from "@/lib/db/schema";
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

/** L'admin corrige le titre de la seule chanson de la base : sa clé garde le titre importé. */
async function correctTitle() {
  const [artist] = await db.select().from(artists);
  const [song] = await songRows();
  const [{ readAt }] = (await db.execute<{ readAt: string }>(sql`SELECT updated_at::text AS "readAt" FROM songs`)).rows;
  const result = await publishSong(db, {
    adminId: actorId,
    songId: song.id,
    readAt,
    payload: {
      ...PAYLOAD,
      titleAr: null,
      titleLatin: "Titre Corrige",
      artists: [{ id: artist.id, nameAr: null, nameLatin: "Saber" }],
    },
  });
  if (!result.ok) throw new Error(result.error);
  return artist.id;
}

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
    const file = {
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
    const run = () => runPublicDomainImport({ db, files: [file], currentYear: 2026, dryRun: false });
    await run();
    await change(await correctTitle());
    const [corrected] = await songRows();
    expect(corrected).toMatchObject({ titleLatin: "Titre Corrige", dedupeKey: songDedupeKey("zied", "Ancien Titre") });

    expect(await run()).toMatchObject({ inserted: 0, updated: 0, locked: 1 });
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
