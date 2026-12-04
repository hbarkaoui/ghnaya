// Dashboard d'admin, lot 3 : renommer un artiste et gérer ses alias (spec 2026-12-04 § 6.2 et § 6.4).
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getAdminArtist } from "@/lib/admin/artistQueries";
import { addArtistAlias, mergeArtists, removeArtistAlias, renameArtist } from "@/lib/admin/artists";
import type { Actor } from "@/lib/admin/events";
import { addRedirect, lockArtistKeys } from "@/lib/catalog/artistRedirects";
import { upsertArtist } from "@/lib/catalog/artists";
import { songDedupeKey } from "@/lib/catalog/songs";
import { db } from "@/lib/db/client";
import { adminEvents, artistRedirects, artists, songs } from "@/lib/db/schema";
import { searchSongs } from "@/lib/search/searchSongs";
import { runPublicDomainImport } from "../../scripts/import/runPublicDomainImport";
import { importSong, insertUser } from "./factories";
import { resetDb } from "./helpers";

let actorId: string;
let actor: Actor;

beforeEach(async () => {
  await resetDb();
  actorId = (await insertUser({ globalRole: "admin" })).id;
  actor = { via: "dashboard", actorId };
});

const artistRows = () => db.select().from(artists);
const artistRow = async (id: string) => (await db.select().from(artists).where(eq(artists.id, id)))[0];
const songRows = () => db.select().from(songs).orderBy(songs.id);
const songRow = async (id: string) => (await db.select().from(songs).where(eq(songs.id, id)))[0];
/** Triées ici : le classement de la base mêle l'arabe et le latin selon sa locale. */
const redirects = async () =>
  (await db.select().from(artistRedirects)).sort((a, b) => (a.identityKey < b.identityKey ? -1 : 1));
const journal = () => db.select().from(adminEvents);
const found = async (query: string) => (await searchSongs(query, { inLyrics: false })).items.map((hit) => hit.id);
const snapshot = async () => ({
  artists: await db.select().from(artists).orderBy(artists.id),
  songs: await songRows(),
  redirects: await redirects(),
  journal: await journal(),
});
/** Un auteur inconnu : la ligne du journal est refusée par la base. */
const ghost = (): Actor => ({ via: "dashboard", actorId: randomUUID() });

const OLD = { nameAr: "صابر الرباعي", nameLatin: "Saber Rebai" };
const NEW = { nameAr: "صابر الرباعي", nameLatin: "Zied Gharsa" };

async function withSong(names: { nameAr?: string; nameLatin?: string } = OLD) {
  const artist = await upsertArtist(db, names);
  const songId = await importSong([artist], "Sidi Mansour");
  return { artist, songId };
}

describe("renameArtist", () => {
  it("écrit noms, clé, alias et redirections, recalcule les chansons (retirées comprises) et journalise", async () => {
    const { artist, songId } = await withSong();
    const removed = await importSong([artist], "Ala Nar");
    await db.update(songs).set({ status: "removed" }).where(eq(songs.id, removed));
    const before = await songRow(songId);

    expect(await renameArtist(db, actor, artist.id, NEW)).toEqual({ ok: true, collisions: [] });

    expect(await artistRow(artist.id)).toMatchObject({ ...NEW, identityKey: "zied gharsa", aliases: ["Saber Rebai"] });
    expect((await artistRow(artist.id)).searchLatin).toContain("zied gharsa");
    expect(await redirects()).toEqual([
      { identityKey: "saber rebai", artistId: artist.id, oldArtistId: null },
      // Le nom arabe, inchangé, mène aussi à l'artiste.
      { identityKey: "صابر الرباعي", artistId: artist.id, oldArtistId: null },
    ]);
    const after = await songRow(songId);
    expect(after.dedupeKey).toBe(songDedupeKey("zied gharsa", "Sidi Mansour"));
    expect(after.searchLatin).toContain("zied gharsa");
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    expect(after.importLocked).toBe(false);
    expect((await songRow(removed)).dedupeKey).toBe(songDedupeKey("zied gharsa", "Ala Nar"));
    expect(await journal()).toMatchObject([
      {
        actorId,
        action: "artist_renamed",
        targetType: "artist",
        targetId: artist.id,
        details: { before: OLD, after: NEW, count: 2, collisions: [] },
      },
    ]);
  });

  it("garde la clé de dédoublonnage de l'artiste principal sur une chanson où il est invité", async () => {
    const main = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    const guest = await upsertArtist(db, OLD);
    const songId = await importSong([main, guest], "Duo");
    await renameArtist(db, actor, guest.id, NEW);
    const row = await songRow(songId);
    expect(row.dedupeKey).toBe(songDedupeKey("hedi jouini", "Duo"));
    expect(row.searchLatin).toContain("zied gharsa");
  });

  it("un import sous l'ancien nom ne crée ni artiste ni doublon, et l'ancien nom retrouve la chanson", async () => {
    const file = (name: string) => ({
      path: "test.yaml",
      content: `
- key: nouba-test
  title_ar: نوبة تجريبية
  artists: [{ name_latin: ${name} }]
  lyricist: تراث
  traditional: true
  dialect: tn
  lyrics: |
    سطر أول من النوبة
    سطر ثاني من النوبة
`,
    });
    const run = () => runPublicDomainImport({ db, files: [file("Saber Rebai")], currentYear: 2026, dryRun: false });
    expect(await run()).toMatchObject({ inserted: 1 });
    const [a] = await artistRows();

    await renameArtist(db, actor, a.id, { nameAr: null, nameLatin: "Zied Gharsa" });

    expect(await run()).toMatchObject({ inserted: 0, updated: 1 });
    expect(await artistRows()).toHaveLength(1);
    const rows = await songRows();
    expect(rows).toHaveLength(1);
    expect(await found("saber rebai")).toEqual([rows[0].id]);
    expect(await found("zied gharsa")).toEqual([rows[0].id]);
  });

  it("retire des alias ceux qui deviennent un nom", async () => {
    const a = await upsertArtist(db, { nameLatin: "Saber Rebai", aliases: ["Zied Gharsa", "Autre"] });
    await renameArtist(db, actor, a.id, { nameAr: null, nameLatin: "Zied Gharsa" });
    expect((await artistRow(a.id)).aliases).toEqual(["Autre", "Saber Rebai"]);
  });

  it("refuse la clé d'un autre artiste, ou redirigée vers un autre, sans rien écrire", async () => {
    const { artist } = await withSong();
    const other = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    await addRedirect(db, "el hedi", other.id, null);
    const before = await snapshot();
    for (const nameLatin of ["Hedi Jouini", "El Hedi"]) {
      expect(await renameArtist(db, actor, artist.id, { nameAr: null, nameLatin })).toEqual({
        ok: false,
        error: "keyTaken",
        artistId: other.id,
      });
    }
    expect(await snapshot()).toEqual(before);
  });

  it("permet de revenir à l'ancien nom : la redirection de la clé reprise disparaît", async () => {
    const { artist, songId } = await withSong({ nameLatin: "Saber Rebai" });
    await renameArtist(db, actor, artist.id, { nameAr: null, nameLatin: "Zied Gharsa" });
    expect(await renameArtist(db, actor, artist.id, { nameAr: null, nameLatin: "Saber Rebai" })).toMatchObject({ ok: true });
    expect(await artistRow(artist.id)).toMatchObject({ identityKey: "saber rebai", aliases: ["Zied Gharsa"] });
    expect(await redirects()).toEqual([{ identityKey: "zied gharsa", artistId: artist.id, oldArtistId: null }]);
    expect((await songRow(songId)).dedupeKey).toBe(songDedupeKey("saber rebai", "Sidi Mansour"));
  });

  it("accepte un changement qui garde la même clé, sans redirection", async () => {
    const a = await upsertArtist(db, { nameLatin: "saber rebai" });
    expect(await renameArtist(db, actor, a.id, { nameAr: null, nameLatin: "Saber Rebai" })).toEqual({
      ok: true,
      collisions: [],
    });
    expect(await redirects()).toEqual([]);
    expect((await artistRow(a.id)).aliases).toEqual(["saber rebai"]);
  });

  it("garde l'ancienne clé d'une chanson dont la nouvelle est prise, et verrouille les deux", async () => {
    const { artist, songId } = await withSong({ nameLatin: "Saber Rebai" });
    const other = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    const holder = await importSong([other], "Autre");
    // Clé laissée par une collision antérieure : aucun artiste ne la porte plus.
    const wanted = songDedupeKey("zied gharsa", "Sidi Mansour");
    await db.update(songs).set({ dedupeKey: wanted }).where(eq(songs.id, holder));

    expect(await renameArtist(db, actor, artist.id, { nameAr: null, nameLatin: "Zied Gharsa" })).toEqual({
      ok: true,
      collisions: [songId],
    });
    expect(await songRow(songId)).toMatchObject({
      dedupeKey: songDedupeKey("saber rebai", "Sidi Mansour"),
      importLocked: true,
    });
    expect(await songRow(holder)).toMatchObject({ dedupeKey: wanted, importLocked: true });
  });

  it("refuse des noms inchangés et un artiste inconnu ou mal formé", async () => {
    const { artist } = await withSong();
    const before = await snapshot();
    expect(await renameArtist(db, actor, artist.id, OLD)).toEqual({ ok: false, error: "unchanged" });
    for (const id of [randomUUID(), "pas-un-uuid"]) {
      expect(await renameArtist(db, actor, id, NEW)).toEqual({ ok: false, error: "notFound" });
    }
    expect(await snapshot()).toEqual(before);
  });

  it("un journal refusé annule tout", async () => {
    const { artist } = await withSong();
    const before = await snapshot();
    await expect(renameArtist(db, ghost(), artist.id, NEW)).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });
});

describe("addArtistAlias", () => {
  it("ajoute l'alias et sa redirection, recalcule la recherche sans toucher aux clés, journalise", async () => {
    const { artist, songId } = await withSong();
    const before = await songRow(songId);

    expect(await addArtistAlias(db, actor, artist.id, "  Amir   el Tarab ")).toEqual({ ok: true });

    expect((await artistRow(artist.id)).aliases).toEqual(["Amir el Tarab"]);
    expect((await artistRow(artist.id)).searchLatin).toContain("amir el tarab");
    expect(await redirects()).toEqual([{ identityKey: "amir el tarab", artistId: artist.id, oldArtistId: null }]);
    const after = await songRow(songId);
    expect(after.dedupeKey).toBe(before.dedupeKey);
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    expect(await found("amir el tarab")).toEqual([songId]);
    expect((await upsertArtist(db, { nameLatin: "Amir El Tarab" })).id).toBe(artist.id);
    expect(await artistRows()).toHaveLength(1);
    expect(await journal()).toMatchObject([
      { action: "artist_alias_added", targetType: "artist", targetId: artist.id, details: { alias: "Amir el Tarab" } },
    ]);
  });

  it("n'écrit pas de redirection pour un alias de la même clé que l'artiste", async () => {
    const { artist } = await withSong();
    expect(await addArtistAlias(db, actor, artist.id, "SABER REBAI")).toEqual({ ok: true });
    expect(await redirects()).toEqual([]);
  });

  it("refuse un alias invalide, déjà là, ou d'un autre artiste, sans rien écrire", async () => {
    const { artist } = await withSong({ ...OLD });
    await addArtistAlias(db, actor, artist.id, "Amir");
    const other = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    await addRedirect(db, "el hedi", other.id, null);
    const before = await snapshot();

    for (const alias of ["", "  ", "!!!", "a".repeat(121)]) {
      expect(await addArtistAlias(db, actor, artist.id, alias)).toEqual({ ok: false, error: "invalid" });
    }
    for (const alias of ["Saber Rebai", " صابر الرباعي ", "Amir"]) {
      expect(await addArtistAlias(db, actor, artist.id, alias)).toEqual({ ok: false, error: "already" });
    }
    for (const alias of ["HEDI JOUINI", "El Hedi"]) {
      expect(await addArtistAlias(db, actor, artist.id, alias)).toEqual({ ok: false, error: "keyTaken", artistId: other.id });
    }
    for (const id of [randomUUID(), "pas-un-uuid"]) {
      expect(await addArtistAlias(db, actor, id, "Nouveau")).toEqual({ ok: false, error: "notFound" });
    }
    expect(await snapshot()).toEqual(before);
    await expect(addArtistAlias(db, ghost(), artist.id, "Nouveau")).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });
});

describe("removeArtistAlias", () => {
  it("retire l'alias et sa redirection : un import recrée un artiste", async () => {
    const { artist, songId } = await withSong();
    await addArtistAlias(db, actor, artist.id, "Amir el Tarab");

    expect(await removeArtistAlias(db, actor, artist.id, "Amir el Tarab")).toBe("removed");

    expect((await artistRow(artist.id)).aliases).toEqual([]);
    expect((await artistRow(artist.id)).searchLatin).not.toContain("amir");
    expect((await songRow(songId)).searchLatin).not.toContain("amir");
    expect(await redirects()).toEqual([]);
    expect((await journal()).map((e) => [e.action, e.details])).toContainEqual([
      "artist_alias_removed",
      { alias: "Amir el Tarab" },
    ]);
    expect((await upsertArtist(db, { nameLatin: "Amir el Tarab" })).id).not.toBe(artist.id);
  });

  it("garde la redirection qu'un autre alias ou un nom utilise encore", async () => {
    const { artist } = await withSong({ nameLatin: "Saber Rebai" });
    await addArtistAlias(db, actor, artist.id, "Amir");
    await addArtistAlias(db, actor, artist.id, "AMIR");
    await renameArtist(db, actor, artist.id, { nameAr: "الأمير", nameLatin: "Zied Gharsa" });
    await addArtistAlias(db, actor, artist.id, "الامير");

    expect(await removeArtistAlias(db, actor, artist.id, "Amir")).toBe("removed");
    // « الامير » a la même clé que le nom arabe, qui n'a pas d'autre redirection.
    expect(await removeArtistAlias(db, actor, artist.id, "الامير")).toBe("removed");

    expect((await redirects()).map((r) => r.identityKey).sort()).toEqual(["amir", "saber rebai", "الامير"].sort());
  });

  it("ne retire jamais la redirection d'un autre artiste", async () => {
    const other = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    await addRedirect(db, "el hedi", other.id, null);
    // Alias posé par un import : la clé est redirigée ailleurs.
    const a = await upsertArtist(db, { nameLatin: "Saber Rebai", aliases: ["El Hedi"] });
    expect(await removeArtistAlias(db, actor, a.id, "El Hedi")).toBe("removed");
    expect(await redirects()).toEqual([{ identityKey: "el hedi", artistId: other.id, oldArtistId: null }]);
  });

  it("refuse un alias absent ou un artiste inconnu, et un journal refusé annule tout", async () => {
    const { artist } = await withSong();
    await addArtistAlias(db, actor, artist.id, "Amir");
    const before = await snapshot();
    expect(await removeArtistAlias(db, actor, artist.id, "Absent")).toBe("notFound");
    expect(await removeArtistAlias(db, actor, randomUUID(), "Amir")).toBe("notFound");
    expect(await removeArtistAlias(db, actor, "pas-un-uuid", "Amir")).toBe("notFound");
    await expect(removeArtistAlias(db, ghost(), artist.id, "Amir")).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });
});

/** L'import du domaine public, tel que lancé en ligne de commande : une chanson par ligne `[clé, artiste, titre]`. */
const importFile = (...entries: Array<[key: string, artist: string, title: string]>) =>
  runPublicDomainImport({
    db,
    currentYear: 2026,
    dryRun: false,
    files: [
      {
        path: "test.yaml",
        content: entries
          .map(
            ([key, artist, title]) => `
- key: ${key}
  title_ar: ${title}
  artists: [{ name_latin: ${artist} }]
  lyricist: تراث
  traditional: true
  dialect: tn
  lyrics: |
    سطر أول من الأغنية
    سطر ثاني من الأغنية
`,
          )
          .join(""),
      },
    ],
  });
const catalogIds = async () => ({
  artists: (await artistRows()).map((a) => a.id).sort(),
  songs: (await songRows()).map((s) => s.id),
});

describe("un nouvel import après les gestes d'un admin", () => {
  it("ne recrée ni artiste ni chanson après un renommage, un ajout d'alias et une fusion", async () => {
    const files: Parameters<typeof importFile> = [
      ["nour", "Cheb Nour", "أغنية النور"],
      ["salha", "Saliha Test", "أغنية الصالحة"],
      ["salouha", "Salouha Test", "أغنية سلوحة"],
    ];
    expect(await importFile(...files)).toMatchObject({ inserted: 3 });
    const idOf = async (name: string) => (await artistRows()).find((a) => a.nameLatin === name)!.id;
    const nour = await idOf("Cheb Nour");
    const kept = await idOf("Saliha Test");
    const merged = await idOf("Salouha Test");

    await renameArtist(db, actor, nour, { nameAr: null, nameLatin: "Nour" });
    expect(await addArtistAlias(db, actor, nour, "Nour el Ain")).toEqual({ ok: true });
    expect(await mergeArtists(db, actor, { keepId: kept, mergedId: merged })).toMatchObject({ ok: true, collisions: [] });
    const before = await catalogIds();

    // Les mêmes fichiers (ancien nom, nom absorbé), puis la chanson créditée sous le nouvel alias.
    expect(await importFile(...files)).toMatchObject({ inserted: 0, updated: 3 });
    expect(await importFile(["nour", "Nour el Ain", "أغنية النور"])).toMatchObject({ inserted: 0, updated: 1 });
    expect(await catalogIds()).toEqual(before);
    expect(before.artists).toEqual([nour, kept].sort());
  });

  it("recrée l'ancien artiste et double sa chanson si l'alias du renommage est retiré, d'où la confirmation", async () => {
    const underOldName = () => upsertArtist(db, { nameLatin: "Cheb Nour" });
    const artist = await underOldName();
    await importSong([artist], "Sidi Mansour");
    await renameArtist(db, actor, artist.id, { nameAr: null, nameLatin: "Nour" });

    expect((await getAdminArtist(db, artist.id))?.aliases).toEqual([
      { name: "Cheb Nour", fromMerge: false, redirected: true, oldAddress: false },
    ]);

    await removeArtistAlias(db, actor, artist.id, "Cheb Nour");
    // Comme LRCLIB quand il retient une autre fiche du même titre : la référence de source change.
    await importSong([await underOldName()], "Sidi Mansour");
    expect(await artistRows()).toHaveLength(2);
    expect(await songRows()).toHaveLength(2);
  });

  it("dit qu'une ancienne adresse est en jeu quand le renommage l'a confiée à l'ancien nom", async () => {
    const a = await upsertArtist(db, { nameLatin: "Cheb Nour" });
    const b = await upsertArtist(db, { nameLatin: "Nour" });
    await mergeArtists(db, actor, { keepId: a.id, mergedId: b.id });
    // Le nom absorbé reprend la tête : sa redirection s'en va, l'ancien nom hérite de l'adresse.
    await renameArtist(db, actor, a.id, { nameAr: null, nameLatin: "Nour" });

    expect((await getAdminArtist(db, a.id))?.aliases).toEqual([
      expect.objectContaining({ name: "Cheb Nour", redirected: true, oldAddress: true }),
    ]);
  });
});

/** Une requête de la base de test attend un verrou consultatif. */
async function waitingOnAdvisory(): Promise<boolean> {
  const res = await db.execute<{ n: string }>(sql`
    SELECT count(*) AS n FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock' AND wait_event = 'advisory'`);
  return Number(res.rows[0].n) > 0;
}

describe("verrou des clés d'artistes", () => {
  it.each([
    ["renameArtist", (id: string) => renameArtist(db, actor, id, NEW)],
    ["addArtistAlias", (id: string) => addArtistAlias(db, actor, id, "Nouveau")],
    ["removeArtistAlias", (id: string) => removeArtistAlias(db, actor, id, "Alias")],
    ["mergeArtists", async (id: string) => mergeArtists(db, actor, { keepId: id, mergedId: randomUUID() })],
  ])("`%s` le prend exclusif avant de verrouiller l'artiste", async (_name, write) => {
    const a = await upsertArtist(db, { ...OLD, aliases: ["Alias"] });
    let pending: Promise<unknown> | undefined;
    await db.transaction(async (tx) => {
      await lockArtistKeys(tx, "shared");
      pending = write(a.id);
      await expect.poll(waitingOnAdvisory).toBe(true);
      // Échoue aussitôt si l'écriture tient déjà la ligne.
      await tx.execute(sql`SELECT 1 FROM artists WHERE id = ${a.id} FOR UPDATE NOWAIT`);
    });
    await pending;
  });
});
