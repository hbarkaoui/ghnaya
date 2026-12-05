// Dashboard d'admin, lot 3 : liste et fiche des artistes, doublons probables (spec 2026-12-04 § 3 et § 6.4).
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getAdminArtist, listAdminArtists } from "@/lib/admin/artistQueries";
import { addArtistAlias, mergeArtists, removeArtistAlias } from "@/lib/admin/artists";
import { probableDuplicates } from "@/lib/admin/duplicates";
import type { Actor } from "@/lib/admin/events";
import { publishSong } from "@/lib/admin/songs";
import { addRedirect } from "@/lib/catalog/artistRedirects";
import { upsertArtist } from "@/lib/catalog/artists";
import { db } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { importSong, insertUser, PAYLOAD } from "./factories";
import { resetDb } from "./helpers";

let actorId: string;
let actor: Actor;

beforeEach(async () => {
  await resetDb();
  actorId = (await insertUser({ globalRole: "admin" })).id;
  actor = { via: "dashboard", actorId };
});

const list = (q = "", page = 1) => listAdminArtists(db, { q, page });
const names = async (q = "") => (await list(q)).items.map((a) => a.nameLatin ?? a.nameAr);
const merge = async (keepId: string, mergedId: string) => {
  const result = await mergeArtists(db, actor, { keepId, mergedId });
  if (!result.ok) throw new Error(result.error);
  return result;
};

describe("listAdminArtists", () => {
  it("trie par nom latin, à défaut arabe, et compte alias et chansons, retirées comprises", async () => {
    const saliha = await upsertArtist(db, { nameLatin: "Saliha", aliases: ["Salouha", "Sliha"] });
    await upsertArtist(db, { nameAr: "علية" });
    await upsertArtist(db, { nameAr: "الهادي الجويني", nameLatin: "Hedi Jouini" });
    await importSong([saliha], "Une");
    const removed = await importSong([saliha], "Deux");
    await db.update(songs).set({ status: "removed" }).where(eq(songs.id, removed));

    const res = await list();

    expect(res).toMatchObject({ total: 3, lastPage: 1 });
    // La place de l'arabe parmi le latin dépend de la locale de la base : comparés entre eux.
    expect(res.items.flatMap((a) => a.nameLatin ?? [])).toEqual(["Hedi Jouini", "Saliha"]);
    expect(res.items.find((a) => a.id === saliha.id)).toEqual({
      id: saliha.id,
      nameAr: null,
      nameLatin: "Saliha",
      aliasCount: 2,
      songCount: 2,
    });
    expect(res.items.find((a) => a.nameAr === "علية")).toMatchObject({ nameLatin: null, aliasCount: 0, songCount: 0 });
  });

  it("cherche par alias, nom arabe, nom latin et arabizi", async () => {
    await upsertArtist(db, { nameAr: "صابر الرباعي", nameLatin: "Saber Rebai", aliases: ["Amir Tarab"] });
    await upsertArtist(db, { nameLatin: "Saliha" });

    expect(await names("amir tarab")).toEqual(["Saber Rebai"]);
    expect(await names("الرباعي")).toEqual(["Saber Rebai"]);
    expect(await names("salih")).toEqual(["Saliha"]);
    // Arabizi : la clé de consonnes rapproche d'un nom écrit en arabe seulement.
    await upsertArtist(db, { nameAr: "فيروز" });
    expect(await names("fayrouz")).toEqual(["فيروز"]);
    expect(await list("introuvable")).toEqual({ items: [], total: 0, lastPage: 1 });
  });

  it("montre tout quand la saisie ne donne aucune condition", async () => {
    await upsertArtist(db, { nameLatin: "Saliha" });
    await upsertArtist(db, { nameLatin: "Oulaya" });
    expect(await names("?!")).toEqual(["Oulaya", "Saliha"]);
  });

  it("pagine par 50 ; au-delà de la dernière page, la liste est vide", async () => {
    await db.execute(sql`
      INSERT INTO artists (name_latin, identity_key)
      SELECT 'Artiste ' || lpad(n::text, 2, '0'), 'artiste ' || n FROM generate_series(1, 51) n`);

    const first = await list();
    expect(first).toMatchObject({ total: 51, lastPage: 2 });
    expect(first.items).toHaveLength(50);
    expect((await list("", 2)).items.map((a) => a.nameLatin)).toEqual(["Artiste 51"]);
    expect(await list("", 3)).toEqual({ items: [], total: 0, lastPage: 1 });
  });
});

describe("getAdminArtist", () => {
  it("est nul pour un identifiant mal formé ou inconnu", async () => {
    expect(await getAdminArtist(db, "saber-rebai")).toBeNull();
    expect(await getAdminArtist(db, randomUUID())).toBeNull();
  });

  it("marque les alias issus d'une fusion, et ceux dont le retrait supprime une redirection", async () => {
    const a = await upsertArtist(db, { nameLatin: "Saber Al Robaii", aliases: ["Saber"] });
    const b = await upsertArtist(db, { nameAr: "صابر رباعي", nameLatin: "Saber Rebai" });
    await addArtistAlias(db, actor, a.id, "Amir Tarab");
    await merge(a.id, b.id);

    expect((await getAdminArtist(db, a.id))?.aliases).toEqual([
      // Alias venu d'un import : aucune redirection à supprimer.
      { name: "Saber", fromMerge: false, redirected: false, oldAddress: false },
      { name: "Amir Tarab", fromMerge: false, redirected: true, oldAddress: false },
      { name: "صابر رباعي", fromMerge: true, redirected: true, oldAddress: true },
      { name: "Saber Rebai", fromMerge: true, redirected: true, oldAddress: true },
    ]);
  });

  it("ne dit pas redirigé un alias dont la clé reste à un nom, à un autre alias ou à un autre artiste", async () => {
    const other = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    await addRedirect(db, "el hedi", other.id, null);
    const a = await upsertArtist(db, { nameLatin: "Saber Rebai", aliases: ["El Hedi", "SABER REBAI"] });
    await addArtistAlias(db, actor, a.id, "Amir");
    await addArtistAlias(db, actor, a.id, "AMIR");
    const redirected = async () => (await getAdminArtist(db, a.id))?.aliases.map((x) => [x.name, x.redirected]);

    expect(await redirected()).toEqual([
      ["El Hedi", false],
      ["SABER REBAI", false],
      ["Amir", false],
      ["AMIR", false],
    ]);
    // Le dernier des deux alias de même clé emporte la redirection avec lui.
    await removeArtistAlias(db, actor, a.id, "Amir");
    expect(await redirected()).toContainEqual(["AMIR", true]);
  });

  it("compte toutes les chansons, et dit s'il en reste une publiée", async () => {
    const artist = await upsertArtist(db, { nameAr: "علية" });
    expect(await getAdminArtist(db, artist.id)).toEqual({
      id: artist.id,
      nameAr: "علية",
      nameLatin: null,
      aliases: [],
      songCount: 0,
      hasPublishedSong: false,
    });

    const songId = await importSong([artist], "Une");
    expect(await getAdminArtist(db, artist.id)).toMatchObject({ songCount: 1, hasPublishedSong: true });
    await db.update(songs).set({ status: "removed" }).where(eq(songs.id, songId));
    expect(await getAdminArtist(db, artist.id)).toMatchObject({ songCount: 1, hasPublishedSong: false });
  });
});

describe("probableDuplicates", () => {
  const pair = async () => ({
    a: await upsertArtist(db, { nameLatin: "Saber Al Robaii" }),
    b: await upsertArtist(db, { nameLatin: "Saber Rebai" }),
  });
  const groups = async (artistId: string) =>
    (await probableDuplicates(db, artistId)).map((group) => group.map((song) => song.id).sort());

  it("trouve la collision issue d'une fusion", async () => {
    const { a, b } = await pair();
    const kept = await importSong([a], "Sidi Mansour");
    const moved = await importSong([b], "Sidi Mansour");
    await importSong([a], "Seule");
    expect(await groups(a.id)).toEqual([]);

    await merge(a.id, b.id);

    expect(await groups(a.id)).toEqual([[kept, moved].sort()]);
    expect((await probableDuplicates(db, a.id))[0][0]).toEqual({
      id: [kept, moved].sort()[0],
      titleAr: null,
      titleLatin: "Sidi Mansour",
      source: "lrclib",
    });
  });

  it("la trouve encore après la correction d'un des deux titres", async () => {
    const { a, b } = await pair();
    const kept = await importSong([a], "Sidi Mansour");
    const moved = await importSong([b], "Sidi Mansour");
    await merge(a.id, b.id);
    const { rows } = await db.execute<{ readAt: string }>(
      sql`SELECT updated_at::text AS "readAt" FROM songs WHERE id = ${moved}`,
    );
    const result = await publishSong(db, {
      adminId: actorId,
      songId: moved,
      readAt: rows[0].readAt,
      payload: {
        ...PAYLOAD,
        titleAr: null,
        titleLatin: "Titre Corrige",
        artists: [{ id: a.id, nameAr: null, nameLatin: "Saber Al Robaii" }],
      },
    });
    expect(result.ok).toBe(true);

    expect(await groups(a.id)).toEqual([[kept, moved].sort()]);
  });

  it.each([
    ["retirée", { status: "removed" as const }],
    ["devenue une contribution", { source: "contribution" as const }],
    ["d'une autre source", { source: "public_domain" as const }],
  ])("ignore une chanson %s", async (_name, change) => {
    const { a, b } = await pair();
    await importSong([a], "Sidi Mansour");
    const moved = await importSong([b], "Sidi Mansour");
    await merge(a.id, b.id);
    await db.update(songs).set(change).where(eq(songs.id, moved));

    expect(await groups(a.id)).toEqual([]);
  });

  it("ignore les chansons où l'artiste est invité", async () => {
    const { a, b } = await pair();
    const guest = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    await importSong([a, guest], "Sidi Mansour");
    await importSong([b, guest], "Sidi Mansour");
    await merge(a.id, b.id);

    expect(await groups(guest.id)).toEqual([]);
    expect(await groups(a.id)).toHaveLength(1);
  });

  it("est vide pour un identifiant mal formé", async () => {
    expect(await probableDuplicates(db, "saber-rebai")).toEqual([]);
  });
});
