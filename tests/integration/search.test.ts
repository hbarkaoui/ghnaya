import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { upsertArtist } from "@/lib/catalog/artists";
import { upsertSong } from "@/lib/catalog/songs";
import { db } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { searchArtists, searchSongs } from "@/lib/search/searchSongs";
import { GOLDEN_QUERIES } from "../fixtures/search-golden";
import { seedFixtures } from "../fixtures/seed";
import { resetDb } from "./helpers";

async function saberId(): Promise<string> {
  const r = await db.execute<{ id: string }>(sql`SELECT id FROM artists WHERE identity_key = 'saber rebai'`);
  return r.rows[0].id;
}

describe("searchSongs : requêtes de référence", () => {
  let ids = new Map<string, string>();
  beforeAll(async () => {
    await resetDb();
    ids = await seedFixtures(db);
  });

  it("écrit chaque chanson fictive sous un UUID distinct", () => {
    expect(new Set(ids.values()).size).toBe(ids.size);
  });

  it.each(GOLDEN_QUERIES)("« %s » place %s dans le top 3", async (query, ref) => {
    const res = await searchSongs(query);
    expect(res.items.slice(0, 3).map((i) => i.id)).toContain(ids.get(ref));
  });
});

describe("searchSongs : barème, sur les échecs du benchmark réel (tâche 15)", () => {
  let ids = new Map<string, string>();
  beforeEach(async () => {
    await resetDb();
    ids = await seedFixtures(db);
  });

  async function addSong(titleLatin: string, artist: string, lyrics: string): Promise<void> {
    const a = await upsertArtist(db, { nameLatin: artist });
    await upsertSong(db, {
      titleLatin,
      lyrics,
      dialect: "other",
      source: "lrclib",
      sourceRef: `bench-${titleLatin}`,
      artists: [{ ...a, role: "main" }],
    });
  }

  it("place un début de texte exact devant un simple début de clé", async () => {
    // « saber rebai » et « Saber Ayoub » ont la même clé « sbrb » : seul le texte les distingue.
    await addSong("Ah Ya Leil", "Saber Ayoub", "سطر تجريبي");
    const items = (await searchSongs("saber rebai")).items;
    const saber = [ids.get("s-sidi-mansour"), ids.get("s-ala-nar")].map((id) => items.findIndex((i) => i.id === id));
    expect(Math.min(...saber)).toBeGreaterThanOrEqual(0);
    expect(items.findIndex((i) => i.titleLatin === "Ah Ya Leil")).toBeGreaterThan(Math.max(...saber));
  });

  it("trouve un titre entier dont la clé n'a que 2 consonnes", async () => {
    // « nasaya » (clé « ns ») ressemble davantage, en trigrammes, à « maya nasri » qu'à « nassaya ».
    await addSong("Nassaya", "Lotfi Bouchnak", "نساية من وقت الصغرى");
    await addSong("3ayish Beek", "Maya Nasri", "سطر تجريبي");
    await addSong("Aaddiha Li", "Maya Nasri", "سطر تجريبي");
    expect((await searchSongs("nasaya")).items[0]?.titleLatin).toBe("Nassaya");
  });

  it("ne laisse pas une suite de 5 consonnes trouvée dans des paroles passer devant un titre proche", async () => {
    // La clé « lhstn » de « el hawa sotan » apparaît, à cheval sur deux mots, dans « ala hastanna ».
    await addSong("El Hawa Sultan", "George Wassouf", "يا عاشقين الهوى سلطان");
    await addSong("Ala Hesabi", "The Synaptik", "ala hastanna ya habibi");
    expect((await searchSongs("el hawa sotan")).items[0]?.titleLatin).toBe("El Hawa Sultan");
  });

  it("préfère une similarité de texte à une similarité de clé de même niveau", async () => {
    // « lhstn » ressemble autant à la clé « ctnlhs » de « Chitana el hass » que le texte au titre attendu.
    await addSong("El Hawa Sultan", "George Wassouf", "يا عاشقين الهوى سلطان");
    await addSong("Chitana", "El Hass", "سطر تجريبي");
    expect((await searchSongs("el hawa sotan")).items[0]?.titleLatin).toBe("El Hawa Sultan");
  });

  it("trouve des paroles qui ont tous les mots de la requête, après celles qui ont la phrase exacte", async () => {
    // La version gardée de « فات الميعاد » chante les reprises : « تفيد بإيه يا ندم » n'y est pas en entier.
    await addSong("Fat El Maad", "Oum Kalthoum", "تفيد بإيه، إيه، إيه يا ندم\nوتعمل إيه يا عتاب");
    await addSong("Fat El Maad (Paused)", "Oum Kalthoum", "تفيد بإيه يا ندم وتعمل إيه يا عتاب");
    await addSong("Ala Bali", "Sherine", "تفيد يا ندم");
    const items = (await searchSongs("تفيد بإيه يا ندم")).items;
    expect(items.map((i) => i.titleLatin)).toEqual(["Fat El Maad (Paused)", "Fat El Maad"]);
    expect(items[1].snippet).toBe("تفيد بإيه، إيه، إيه يا ندم");
  });
});

describe("searchSongs : comportements", () => {
  let ids = new Map<string, string>();
  beforeEach(async () => {
    await resetDb();
    ids = await seedFixtures(db);
  });

  it("met la chanson cherchée en tête", async () => {
    expect((await searchSongs("sidi mansour")).items[0].id).toBe(ids.get("s-sidi-mansour"));
    expect((await searchSongs("3la nar")).items[0].id).toBe(ids.get("s-ala-nar"));
  });

  it("refuse une requête trop courte", async () => {
    expect(await searchSongs(" a ")).toEqual({ items: [], total: 0, page: 1, tooShort: true });
    expect((await searchSongs("!!")).tooShort).toBe(true);
  });

  it("ne remonte pas tout le catalogue pour une clé de consonnes très courte", async () => {
    // « ya lella » a pour clé « l » : seule la chanson qui porte ce titre doit sortir (écart 4).
    expect((await searchSongs("ya lella")).items.map((i) => i.id)).toEqual([ids.get("s-ya-lella")]);
  });

  it("exclut les chansons retirées", async () => {
    await db.update(songs).set({ status: "removed" }).where(eq(songs.id, ids.get("s-sidi-mansour")!));
    const res = await searchSongs("sidi mansour");
    expect(res.items.map((i) => i.id)).not.toContain(ids.get("s-sidi-mansour"));
  });

  it("filtre par dialecte", async () => {
    expect((await searchSongs("sidi mansour", { dialect: "eg" })).total).toBe(0);
    expect((await searchSongs("sidi mansour", { dialect: "tn" })).total).toBe(1);
  });

  it("filtre par artiste", async () => {
    const res = await searchSongs("طول شوية", { artistId: await saberId() });
    expect(res.items.map((i) => i.id).sort()).toEqual([ids.get("s-sidi-mansour"), ids.get("s-ala-nar")].sort());
  });

  it("renvoie l'extrait de paroles et les artistes", async () => {
    const chebbi = (await searchSongs("يستجيب القدر")).items[0];
    expect(chebbi.snippet).toBe("فلا بد أن يستجيب القدر");
    const sidi = (await searchSongs("sidi mansour")).items[0];
    expect(sidi.artists[0]).toMatchObject({ nameLatin: "Saber Rebai", role: "main" });
    expect(sidi.snippet).toBeNull();
  });

  it("trouve les paroles arabes depuis une requête en arabizi", async () => {
    const sidi = (await searchSongs("khalli el ghnaya")).items.find((i) => i.id === ids.get("s-sidi-mansour"));
    expect(sidi?.snippet).toBe("خلّي الغناية تكمّل");
  });

  it("ne renvoie pas les paroles complètes", async () => {
    const hit = (await searchSongs("sidi mansour")).items[0];
    expect(Object.keys(hit).sort()).toEqual(["artists", "dialect", "id", "snippet", "titleAr", "titleLatin"]);
  });

  it("pagine et compte : au-delà de la dernière page, aucun résultat et un total à 0", async () => {
    const res = await searchSongs("طول شوية");
    expect(res.total).toBeGreaterThanOrEqual(2);
    expect(await searchSongs("طول شوية", { page: 2 })).toEqual({ items: [], total: 0, page: 2, tooShort: false });
  });

  it("ramène une page invalide à 1", async () => {
    expect((await searchSongs("sidi mansour", { page: 0 })).page).toBe(1);
    expect((await searchSongs("sidi mansour", { page: Number.NaN })).page).toBe(1);
  });
});

describe("searchSongs : filtre de champ et tri alphabétique", () => {
  let ids = new Map<string, string>();
  beforeAll(async () => {
    await resetDb();
    ids = await seedFixtures(db);
  });

  const found = async (query: string, field: "titre" | "paroles") =>
    (await searchSongs(query, { field })).items.map((i) => i.id);

  it("« Chanson » ne trouve pas par l'artiste", async () => {
    expect(await found("sidi mansour", "titre")).toContain(ids.get("s-sidi-mansour"));
    expect(await found("saber rebai", "titre")).toEqual([]);
  });

  it("« Artiste » liste les artistes qui ont des chansons publiées, pas les titres", async () => {
    const res = await searchArtists("saber rebai", { sortLocale: "fr" });
    expect(res.items[0]).toMatchObject({ nameLatin: "Saber Rebai", songCount: 2 });
    expect(res.total).toBe(res.items.length);
    expect((await searchArtists("sidi mansour")).items).toEqual([]);
    expect((await searchArtists("a")).tooShort).toBe(true);
    await db.update(songs).set({ status: "removed" });
    expect((await searchArtists("saber rebai")).items).toEqual([]);
    await db.update(songs).set({ status: "published" });
  });

  it("« Paroles » ne trouve que dans les paroles, avec l'extrait", async () => {
    const res = await searchSongs("طول شوية", { field: "paroles" });
    expect(res.total).toBeGreaterThan(0);
    expect(res.items.every((i) => i.snippet !== null)).toBe(true);
  });

  it("avec sortLocale : le meilleur résultat d'abord, puis les titres dans l'ordre", async () => {
    const relevance = await searchSongs("saber rebai");
    const sorted = await searchSongs("saber rebai", { sortLocale: "fr" });
    expect(sorted.total).toBe(relevance.total);
    expect(sorted.items[0].id).toBe(relevance.items[0].id);
    const rest = sorted.items.slice(1).map((i) => i.titleLatin ?? i.titleAr ?? "");
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)));
  });
});
