// Dashboard d'admin, lot 2 : lecture de la liste des chansons (spec 2026-12-04 § 5.1).
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { type AdminSongFilters, NO_SONG_FILTERS } from "@/lib/admin/songFilters";
import { listAdminSongs } from "@/lib/admin/songQueries";
import { upsertArtist } from "@/lib/catalog/artists";
import { upsertSong } from "@/lib/catalog/songs";
import { db } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { insertSong } from "./factories";
import { resetDb } from "./helpers";

const list = (filters: Partial<AdminSongFilters> = {}) => listAdminSongs(db, { ...NO_SONG_FILTERS, ...filters });
const titles = async (filters: Partial<AdminSongFilters> = {}) =>
  (await list(filters)).items.map((s) => s.titleLatin ?? s.titleAr);

/** Chanson avec ses colonnes de recherche ; `set` change ensuite ce que l'import ne règle pas. */
async function addSong(
  input: { titleAr?: string; titleLatin?: string; artists: string[]; lyrics?: string },
  set: Partial<typeof songs.$inferInsert> = {},
) {
  const refs = [];
  for (const [i, nameLatin] of input.artists.entries()) {
    refs.push({ ...(await upsertArtist(db, { nameLatin })), role: i === 0 ? ("main" as const) : ("feat" as const) });
  }
  const { id } = await upsertSong(db, {
    titleAr: input.titleAr,
    titleLatin: input.titleLatin,
    lyrics: input.lyrics ?? "سطر تجريبي",
    dialect: "other",
    source: "lrclib",
    sourceRef: randomUUID(),
    artists: refs,
  });
  if (Object.keys(set).length > 0) await db.update(songs).set(set).where(eq(songs.id, id));
  return { id, artistIds: refs.map((r) => r.id) };
}

const day = (n: number) => new Date(Date.UTC(2026, 10, n));

describe("listAdminSongs sans recherche", () => {
  beforeEach(resetDb);

  it("rend les chansons, retirées comprises, de la dernière mise à jour à la plus ancienne", async () => {
    const old = await addSong({ titleLatin: "Ancienne", artists: ["Saliha", "Ali Riahi"] }, { updatedAt: day(1) });
    await addSong({ titleLatin: "Retirée", artists: ["Saliha"] }, { updatedAt: day(3), status: "removed" });
    await addSong({ titleAr: "وسط", artists: ["Saliha"] }, { updatedAt: day(2), source: "contribution", dialect: "tn" });

    const res = await list();
    expect(res).toMatchObject({ total: 3, lastPage: 1, tooShort: false, artist: null });
    expect(res.items.map((s) => s.titleLatin ?? s.titleAr)).toEqual(["Retirée", "وسط", "Ancienne"]);
    expect(res.items[2]).toEqual({
      id: old.id,
      titleAr: null,
      titleLatin: "Ancienne",
      dialect: "other",
      source: "lrclib",
      status: "published",
      artists: [
        { id: old.artistIds[0], nameAr: null, nameLatin: "Saliha", role: "main" },
        { id: old.artistIds[1], nameAr: null, nameLatin: "Ali Riahi", role: "feat" },
      ],
    });
  });

  it("filtre par statut, dialecte, source et artiste", async () => {
    const a = await addSong({ titleLatin: "A", artists: ["Saliha"] }, { updatedAt: day(3), status: "removed" });
    const b = await addSong({ titleLatin: "B", artists: ["Oulaya", "Saliha"] }, { updatedAt: day(2), dialect: "tn" });
    await addSong({ titleLatin: "C", artists: ["Oulaya"] }, { updatedAt: day(1), source: "public_domain" });

    expect(await titles({ state: "removed" })).toEqual(["A"]);
    expect(await titles({ state: "published" })).toEqual(["B", "C"]);
    expect(await titles({ dialect: "tn" })).toEqual(["B"]);
    expect(await titles({ source: "public_domain" })).toEqual(["C"]);
    // Principal ou invité.
    expect(await titles({ artistId: a.artistIds[0] })).toEqual(["A", "B"]);
    expect(await titles({ artistId: a.artistIds[0], state: "published" })).toEqual(["B"]);
    expect((await list({ artistId: b.artistIds[0] })).artist).toEqual({
      id: b.artistIds[0],
      nameAr: null,
      nameLatin: "Oulaya",
    });
    expect(await list({ artistId: randomUUID() })).toMatchObject({ items: [], total: 0, artist: null });
  });

  it("pagine par 50 ; au-delà de la dernière page, la liste est vide", async () => {
    for (let i = 0; i < 51; i++) await insertSong(`S${i}`);
    const first = await list();
    expect(first).toMatchObject({ total: 51, lastPage: 2 });
    expect(first.items).toHaveLength(50);
    const second = await list({ page: 2 });
    expect(second).toMatchObject({ total: 51, lastPage: 2 });
    expect(second.items).toHaveLength(1);
    expect(first.items.map((s) => s.id)).not.toContain(second.items[0].id);
    expect(await list({ page: 3 })).toMatchObject({ items: [], total: 0 });
  });
});

describe("listAdminSongs avec recherche", () => {
  beforeEach(async () => {
    await resetDb();
    await addSong({ titleLatin: "Sidi Mansour", artists: ["Saber Rebai"] }, { dialect: "tn" });
    await addSong({ titleAr: "تحت الياسمينة في الليل", artists: ["Hedi Jouini"] }, { status: "removed" });
    await addSong({ titleLatin: "Ya Mnajjem", artists: ["Oulaya"], lyrics: "شفت القمر فوق الصومعة" });
  });

  it("trouve par titre latin, titre arabe, nom d'artiste et arabizi, chansons retirées comprises", async () => {
    expect(await titles({ q: "sidi mansour" })).toEqual(["Sidi Mansour"]);
    expect(await titles({ q: "الياسمينة" })).toEqual(["تحت الياسمينة في الليل"]);
    expect(await titles({ q: "jouini" })).toEqual(["تحت الياسمينة في الليل"]);
    expect(await titles({ q: "ta7t el yasmina" })).toEqual(["تحت الياسمينة في الليل"]);
    expect(await list({ q: "saber rebai" })).toMatchObject({ total: 1, lastPage: 1, tooShort: false });
  });

  it("ne cherche pas dans les paroles", async () => {
    expect(await titles({ q: "القمر فوق الصومعة" })).toEqual([]);
    expect(await titles({ q: "chouft el qmar" })).toEqual([]);
  });

  it("combine la recherche et les filtres", async () => {
    expect(await titles({ q: "sidi mansour", dialect: "tn" })).toEqual(["Sidi Mansour"]);
    expect(await titles({ q: "sidi mansour", state: "removed" })).toEqual([]);
    expect(await titles({ q: "jouini", state: "removed" })).toEqual(["تحت الياسمينة في الليل"]);
  });

  it("trie par score, puis par titre, sans tenir compte de la date de mise à jour", async () => {
    await addSong({ titleLatin: "Mansoura Zina", artists: ["Oulaya"] }, { updatedAt: day(1) });
    await addSong({ titleLatin: "Ah Mansour", artists: ["Oulaya"] }, { updatedAt: day(2) });
    await addSong({ titleLatin: "Mansour", artists: ["Zied"] }, { updatedAt: day(3) });
    await addSong({ titleLatin: "Mansour", artists: ["Amel"] }, { updatedAt: day(4) });
    const found = (await list({ q: "mansoura zina" })).items.map((s) => s.titleLatin);
    expect(found[0]).toBe("Mansoura Zina");
    // Dans l'ordre alphabétique, « Ah Mansour » passerait devant.
    expect(found).toContain("Ah Mansour");
    const tied = (await list({ q: "mansour" })).items.filter((s) => s.titleLatin === "Mansour");
    expect(tied.map((s) => s.id)).toEqual(tied.map((s) => s.id).sort());
  });

  it("signale une recherche trop courte, sans rien rendre", async () => {
    for (const q of ["s", "?!", "ي"]) {
      expect(await list({ q })).toEqual({ items: [], total: 0, lastPage: 1, tooShort: true, artist: null });
    }
    expect((await list({ q: "" })).tooShort).toBe(false);
  });
});
