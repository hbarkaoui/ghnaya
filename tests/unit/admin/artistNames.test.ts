// Dashboard d'admin, lot 3 : noms d'artiste saisis au dashboard (spec 2026-12-04 § 6.2).
import { describe, expect, it } from "vitest";
import { cleanArtistName, parseArtistNames } from "@/lib/admin/artistNames";
import { ARTIST_NAME_MAX_LENGTH } from "@/lib/contribution/validate";

describe("cleanArtistName", () => {
  it("réduit les espaces et retire l'octet nul", () => {
    expect(cleanArtistName("  Saber \t\n  Re\u0000bai ")).toBe("Saber Rebai");
  });

  it("donne une chaîne vide pour une valeur vide ou absente", () => {
    for (const raw of ["", "   ", "\u0000", undefined, null, 12]) expect(cleanArtistName(raw)).toBe("");
  });
});

describe("parseArtistNames", () => {
  it("rend les noms nettoyés, nul pour celui qui manque", () => {
    expect(parseArtistNames("  صابر   الرباعي ", " Saber  Rebai ")).toEqual({
      ok: true,
      names: { nameAr: "صابر الرباعي", nameLatin: "Saber Rebai" },
    });
    expect(parseArtistNames("صابر", null)).toEqual({ ok: true, names: { nameAr: "صابر", nameLatin: null } });
    expect(parseArtistNames("", "Saber")).toEqual({ ok: true, names: { nameAr: null, nameLatin: "Saber" } });
  });

  it.each([
    ["missing", " ", undefined],
    ["tooLong", "ص".repeat(ARTIST_NAME_MAX_LENGTH + 1), null],
    ["tooLong", null, "a".repeat(ARTIST_NAME_MAX_LENGTH + 1)],
    ["arNotArabic", "Saber", null],
    ["latinHasArabic", null, "صابر"],
    ["latinHasArabic", null, "Saber صابر"],
    ["unusable", null, "!!!"],
    // Le nom d'identité est le latin : un latin sans lettre ni chiffre n'est pas sauvé par l'arabe.
    ["unusable", "صابر", "***"],
  ])("refuse : %s (%j, %j)", (error, ar, latin) => {
    expect(parseArtistNames(ar, latin)).toEqual({ ok: false, error });
  });

  it("accepte la longueur maximale", () => {
    expect(parseArtistNames(null, "a".repeat(ARTIST_NAME_MAX_LENGTH)).ok).toBe(true);
  });
});
