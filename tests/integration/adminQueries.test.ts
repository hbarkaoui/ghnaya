// Dashboard d'admin, lot 1 : lectures de la liste et de la fiche d'un compte (spec 2026-12-04 § 4.1).
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { getAdminUser, listUsers } from "@/lib/admin/queries";
import { type AdminUserFilters, parseUserFilters } from "@/lib/admin/userFilters";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { insertClub, insertReport, insertRevision, insertSong, insertUser } from "./factories";
import { resetDb } from "./helpers";

const list = (filters: Partial<AdminUserFilters> = {}) => listUsers(db, { ...parseUserFilters({}), ...filters });
const names = async (filters: Partial<AdminUserFilters> = {}) => (await list(filters)).items.map((u) => u.name);

describe("listUsers", () => {
  beforeEach(resetDb);

  it("cherche dans le nom et dans l'adresse, sans tenir compte de la casse, triés par nom puis adresse", async () => {
    await insertUser({ name: "Sami", email: "sami@example.com" });
    await insertUser({ name: "Leïla", email: "zed@jasmins.tn" });
    await insertUser({ name: "Leïla", email: "abc@example.com" });
    expect(await names()).toEqual(["Leïla", "Leïla", "Sami"]);
    expect((await list()).items.map((u) => u.email)).toEqual(["abc@example.com", "zed@jasmins.tn", "sami@example.com"]);
    expect(await names({ q: "SAM" })).toEqual(["Sami"]);
    expect(await names({ q: "jasmins" })).toEqual(["Leïla"]);
    expect(await names({ q: "personne" })).toEqual([]);
  });

  it("prend %, _ et \\ au pied de la lettre", async () => {
    await insertUser({ name: "100% malouf" });
    await insertUser({ name: "A_B" });
    await insertUser({ name: "C\\D" });
    await insertUser({ name: "Sami" });
    expect(await names({ q: "%" })).toEqual(["100% malouf"]);
    expect(await names({ q: "_" })).toEqual(["A_B"]);
    expect(await names({ q: "\\" })).toEqual(["C\\D"]);
  });

  it("filtre par rôle et par état", async () => {
    await insertUser({ name: "Amel", globalRole: "admin" });
    await insertUser({ name: "Mod", globalRole: "moderator", isAnimator: true });
    await insertUser({ name: "Nour" });
    await insertUser({ name: "Sus", suspendedAt: new Date(), suspensionReason: "Spam." });
    expect(await names({ role: "admin" })).toEqual(["Amel"]);
    expect(await names({ role: "moderator" })).toEqual(["Mod"]);
    expect(await names({ role: "member" })).toEqual(["Nour", "Sus"]);
    expect(await names({ role: "animator" })).toEqual(["Mod"]);
    expect(await names({ state: "suspended" })).toEqual(["Sus"]);
    expect(await names({ state: "active" })).toEqual(["Amel", "Mod", "Nour"]);
    expect(await names({ role: "member", state: "active", q: "no" })).toEqual(["Nour"]);
  });

  it("pagine par 50", async () => {
    await db.insert(users).values(
      Array.from({ length: 51 }, (_, i) => ({ name: `P${String(i).padStart(2, "0")}`, email: `p${i}@example.com` })),
    );
    const first = await list();
    expect(first).toMatchObject({ total: 51, lastPage: 2 });
    expect(first.items).toHaveLength(50);
    expect(await names({ page: 2 })).toEqual(["P50"]);
    expect(await list({ q: "introuvable" })).toEqual({ items: [], total: 0, lastPage: 1 });
  });
});

describe("getAdminUser", () => {
  beforeEach(resetDb);

  it("rend la fiche, avec les clubs et les compteurs du compte", async () => {
    const lastActiveAt = new Date("2026-11-30T10:00:00Z");
    const leila = await insertUser({ name: "Leïla", suspendedAt: new Date(), suspensionReason: "Spam.", lastActiveAt });
    const other = await insertUser();
    await insertClub({ name: "Les Jasmins", slug: "les-jasmins", animatorIds: [leila.id] });
    const songId = await insertSong("Ya Lili");
    await insertRevision({ authorId: leila.id });
    await insertRevision({ authorId: leila.id, songId });
    await insertRevision({ authorId: other.id });
    await insertReport({ songId, reporterId: leila.id });
    await insertReport({ songId });

    expect(await getAdminUser(db, leila.id)).toEqual({
      id: leila.id,
      name: "Leïla",
      email: leila.email,
      globalRole: "member",
      isAnimator: false,
      suspendedAt: expect.any(Date),
      lastActiveAt,
      createdAt: expect.any(Date),
      suspensionReason: "Spam.",
      clubs: [{ slug: "les-jasmins", name: "Les Jasmins", role: "animator" }],
      revisionCount: 2,
      reportCount: 1,
    });
  });

  it("rend null pour un identifiant mal formé ou inconnu", async () => {
    expect(await getAdminUser(db, "pas-un-uuid")).toBeNull();
    expect(await getAdminUser(db, randomUUID())).toBeNull();
  });
});
