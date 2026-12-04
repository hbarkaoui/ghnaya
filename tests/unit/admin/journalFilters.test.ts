// Dashboard d'admin, lot 1 : filtre et page du journal, gardés dans l'adresse.
import { describe, expect, it } from "vitest";
import { adminJournalHref, parseJournalFilters } from "@/lib/admin/journalFilters";

describe("parseJournalFilters", () => {
  it("lit cible et page", () => {
    expect(parseJournalFilters({ cible: "song", page: "3" })).toEqual({ targetType: "song", page: 3 });
    for (const cible of ["user", "artist"]) expect(parseJournalFilters({ cible }).targetType).toBe(cible);
  });

  it("ignore une cible inconnue, et ramène à 1 une page qui n'est pas un entier positif", () => {
    expect(parseJournalFilters({ cible: "club" })).toEqual({ targetType: null, page: 1 });
    for (const page of ["0", "-2", "1.5", "abc", "", "1e300"]) expect(parseJournalFilters({ page }).page).toBe(1);
  });
});

describe("adminJournalHref", () => {
  it("garde le filtre d'une page à l'autre, sans paramètre inutile", () => {
    expect(adminJournalHref({ targetType: null, page: 1 })).toBe("/admin/journal");
    expect(adminJournalHref({ targetType: "user", page: 2 })).toBe("/admin/journal?cible=user&page=2");
  });
});
