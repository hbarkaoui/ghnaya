// Dashboard d'admin, lot 2 : filtres de la liste des chansons, gardés dans l'adresse.
import { describe, expect, it } from "vitest";
import { adminSongsHref, NO_SONG_FILTERS, parseSongFilters } from "@/lib/admin/songFilters";
import { DIALECTS, SONG_SOURCES } from "@/types/catalog";

const ARTIST = "3f2b8c1a-9d4e-4f6a-8b7c-1e2d3c4b5a69";

describe("parseSongFilters", () => {
  it("donne les valeurs par défaut sans paramètre", () => {
    expect(NO_SONG_FILTERS).toEqual({ q: "", state: null, dialect: null, source: null, artistId: null, page: 1 });
    expect(parseSongFilters({})).toEqual(NO_SONG_FILTERS);
  });

  it("lit q, etat, dialecte, source, artiste et page", () => {
    expect(
      parseSongFilters({ q: " ya lili ", etat: "retiree", dialecte: "tn", source: "lrclib", artiste: ARTIST, page: "3" }),
    ).toEqual({ q: "ya lili", state: "removed", dialect: "tn", source: "lrclib", artistId: ARTIST, page: 3 });
    expect(parseSongFilters({ etat: "publiee" }).state).toBe("published");
    for (const dialecte of DIALECTS) expect(parseSongFilters({ dialecte }).dialect).toBe(dialecte);
    for (const source of SONG_SOURCES) expect(parseSongFilters({ source }).source).toBe(source);
  });

  it("ignore les valeurs inconnues, et un artiste qui n'est pas un UUID", () => {
    expect(
      parseSongFilters({ etat: "removed", dialecte: "fr", source: "genius", artiste: "saber-rebai", page: "0" }),
    ).toEqual(NO_SONG_FILTERS);
    expect(parseSongFilters({ artiste: `${ARTIST}'` }).artistId).toBeNull();
  });

  it("prend la première valeur d'un paramètre répété, et retire l'octet nul que PostgreSQL refuse", () => {
    expect(parseSongFilters({ q: ["a", "b"], etat: ["retiree", "publiee"] })).toMatchObject({ q: "a", state: "removed" });
    expect(parseSongFilters({ q: "a\u0000b" }).q).toBe("ab");
  });
});

describe("adminSongsHref", () => {
  it("n'écrit pas les valeurs par défaut", () => {
    expect(adminSongsHref(NO_SONG_FILTERS)).toBe("/admin/chansons");
  });

  it("écrit les filtres, relus à l'identique", () => {
    const filters = {
      q: "a&b يا ليلي",
      state: "published",
      dialect: "maghreb_other",
      source: "public_domain",
      artistId: ARTIST,
      page: 2,
    } as const;
    const href = adminSongsHref(filters);
    expect(href).toContain(`etat=publiee&dialecte=maghreb_other&source=public_domain&artiste=${ARTIST}&page=2`);
    expect(parseSongFilters(Object.fromEntries(new URL(href, "http://x").searchParams))).toEqual(filters);
    expect(adminSongsHref({ ...NO_SONG_FILTERS, state: "removed" })).toBe("/admin/chansons?etat=retiree");
  });
});
