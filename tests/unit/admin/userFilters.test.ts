// Dashboard d'admin, lot 1 : filtres de la liste des comptes, gardés dans l'adresse.
import { describe, expect, it } from "vitest";
import { adminUsersHref, parseUserFilters } from "@/lib/admin/userFilters";

const DEFAULTS = { q: "", role: null, state: null, page: 1 } as const;

describe("parseUserFilters", () => {
  it("donne les valeurs par défaut sans paramètre", () => {
    expect(parseUserFilters({})).toEqual(DEFAULTS);
  });

  it("lit q, role, etat et page", () => {
    expect(parseUserFilters({ q: " leila ", role: "animator", etat: "suspendu", page: "3" })).toEqual({
      q: "leila",
      role: "animator",
      state: "suspended",
      page: 3,
    });
    for (const role of ["member", "moderator", "admin"]) expect(parseUserFilters({ role }).role).toBe(role);
    expect(parseUserFilters({ etat: "actif" }).state).toBe("active");
  });

  it("ignore les valeurs inconnues", () => {
    expect(parseUserFilters({ role: "root", etat: "active", page: "0" })).toEqual(DEFAULTS);
    for (const page of ["-2", "1.5", "abc", "", "1e300"]) expect(parseUserFilters({ page }).page).toBe(1);
  });

  it("prend la première valeur d'un paramètre répété, et retire l'octet nul que PostgreSQL refuse", () => {
    expect(parseUserFilters({ q: ["a", "b"], role: ["admin", "member"] })).toMatchObject({ q: "a", role: "admin" });
    expect(parseUserFilters({ q: "a\u0000b" }).q).toBe("ab");
  });
});

describe("adminUsersHref", () => {
  it("n'écrit pas les valeurs par défaut", () => {
    expect(adminUsersHref(DEFAULTS)).toBe("/admin/comptes");
  });

  it("écrit les filtres, relus à l'identique", () => {
    const filters = { q: "a&b c", role: "moderator", state: "active", page: 2 } as const;
    const href = adminUsersHref(filters);
    expect(href).toBe("/admin/comptes?q=a%26b+c&role=moderator&etat=actif&page=2");
    expect(parseUserFilters(Object.fromEntries(new URL(href, "http://x").searchParams))).toEqual(filters);
    expect(adminUsersHref({ ...DEFAULTS, state: "suspended" })).toBe("/admin/comptes?etat=suspendu");
  });
});
