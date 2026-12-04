// Dashboard d'admin, lot 3 : recherche et page de la liste des artistes, gardées dans l'adresse.
import { describe, expect, it } from "vitest";
import { adminArtistsHref, parseArtistFilters } from "@/lib/admin/artistFilters";

describe("parseArtistFilters", () => {
  it("donne les valeurs par défaut sans paramètre", () => {
    expect(parseArtistFilters({})).toEqual({ q: "", page: 1 });
  });

  it("lit q et page", () => {
    expect(parseArtistFilters({ q: " saber ", page: "3" })).toEqual({ q: "saber", page: 3 });
  });

  it("ignore les paramètres inconnus et une page qui n'est pas un entier positif", () => {
    for (const page of ["0", "-2", "1.5", "abc"]) {
      expect(parseArtistFilters({ page, tri: "nom", etat: "retiree" })).toEqual({ q: "", page: 1 });
    }
  });

  it("prend la première valeur d'un paramètre répété, et retire l'octet nul que PostgreSQL refuse", () => {
    expect(parseArtistFilters({ q: ["sa\u0000ber", "autre"], page: ["2", "9"] })).toEqual({ q: "saber", page: 2 });
  });
});

describe("adminArtistsHref", () => {
  it("n'écrit ni la recherche vide ni la page 1", () => {
    expect(adminArtistsHref({ q: "", page: 1 })).toBe("/admin/artistes");
  });

  it("écrit une adresse qui se relit à l'identique", () => {
    const filters = { q: "صابر & co", page: 2 };
    const href = adminArtistsHref(filters);
    expect(href.startsWith("/admin/artistes?")).toBe(true);
    expect(parseArtistFilters(Object.fromEntries(new URLSearchParams(href.split("?")[1])))).toEqual(filters);
  });
});
