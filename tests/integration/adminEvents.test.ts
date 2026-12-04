// Dashboard d'admin, lot 1 : journal des actions d'administration (spec 2026-12-04 § 4.4).
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { ADMIN_PAGE_SIZE, listAdminEvents, logAdminEvent } from "@/lib/admin/events";
import { db } from "@/lib/db/client";
import { adminEvents, artists, songs, users } from "@/lib/db/schema";
import { runRetention } from "@/lib/retention/retention";
import { insertSong, insertUser } from "./factories";
import { resetDb } from "./helpers";

const all = () => listAdminEvents(db, { targetType: null, page: 1 });

describe("journal d'administration", () => {
  beforeEach(resetDb);

  it("liste du plus récent au plus ancien, avec les noms lus à l'affichage", async () => {
    const admin = await insertUser({ name: "Amel" });
    const leila = await insertUser({ name: "Leïla" });

    await logAdminEvent(db, { via: "dashboard", actorId: admin.id }, {
      action: "user_suspended", targetType: "user", targetId: leila.id, details: { reason: "Abus." },
    });
    await logAdminEvent(db, { via: "cli" }, { action: "user_unsuspended", targetType: "user", targetId: leila.id });

    const { items, total, lastPage } = await all();

    expect({ total, lastPage }).toEqual({ total: 2, lastPage: 1 });
    expect(items).toMatchObject([
      { action: "user_unsuspended", via: "cli", actorName: null, targetName: "Leïla", details: {} },
      {
        action: "user_suspended", via: "dashboard", actorName: "Amel", targetType: "user",
        targetId: leila.id, targetName: "Leïla", details: { reason: "Abus." },
      },
    ]);
    expect(items[0].createdAt).toBeInstanceOf(Date);
  });

  it("garde la ligne quand la cible ou l'acteur est supprimé, sans leur nom", async () => {
    const admin = await insertUser({ name: "Amel" });
    const leila = await insertUser();
    await logAdminEvent(db, { via: "dashboard", actorId: admin.id }, {
      action: "user_closed", targetType: "user", targetId: leila.id,
    });

    await db.delete(users).where(eq(users.id, leila.id));
    expect((await all()).items).toMatchObject([{ actorName: "Amel", targetId: leila.id, targetName: null }]);

    await db.delete(users).where(eq(users.id, admin.id));
    expect((await all()).items).toMatchObject([{ via: "dashboard", actorName: null }]);
  });

  it("nomme une chanson par son titre arabe, sinon latin, et un artiste par son nom", async () => {
    const latin = await insertSong("Lamouni");
    const both = await insertSong("Sidi Mansour");
    await db.update(songs).set({ titleAr: "سيدي منصور" }).where(eq(songs.id, both));
    const [artist] = await db
      .insert(artists)
      .values({ nameLatin: "Hedi Jouini", identityKey: "hedi jouini" })
      .returning({ id: artists.id });

    await logAdminEvent(db, { via: "cli" }, { action: "songs_removed", targetType: "song", targetId: latin });
    await logAdminEvent(db, { via: "cli" }, { action: "songs_restored", targetType: "song", targetId: both });
    await logAdminEvent(db, { via: "cli" }, { action: "songs_removed", targetType: "artist", targetId: artist.id });

    expect((await all()).items.map((e) => e.targetName)).toEqual(["Hedi Jouini", "سيدي منصور", "Lamouni"]);
  });

  it("filtre par type de cible et pagine", async () => {
    const leila = await insertUser();
    for (let i = 0; i <= ADMIN_PAGE_SIZE; i += 1) {
      await logAdminEvent(db, { via: "cli" }, { action: "roles_changed", targetType: "user", targetId: leila.id });
    }
    // Retrait en masse : pas de cible unique.
    await logAdminEvent(db, { via: "cli" }, { action: "songs_removed", targetType: "song", targetId: null });

    const first = await listAdminEvents(db, { targetType: "user", page: 1 });
    const second = await listAdminEvents(db, { targetType: "user", page: 2 });

    expect(first).toMatchObject({ total: 51, lastPage: 2 });
    expect(first.items).toHaveLength(50);
    expect(second.items).toHaveLength(1);
    expect((await listAdminEvents(db, { targetType: "song", page: 1 })).items).toMatchObject([
      { targetId: null, targetName: null },
    ]);
    expect((await all()).total).toBe(52);
  });

  it("n'écrit rien si la transaction de l'action est annulée", async () => {
    await expect(
      db.transaction(async (tx) => {
        await logAdminEvent(tx, { via: "cli" }, { action: "songs_removed", targetType: "song", targetId: null });
        throw new Error("annulée");
      }),
    ).rejects.toThrow("annulée");

    expect((await all()).total).toBe(0);
  });

  it("efface les lignes de plus d'un an à la tâche nocturne", async () => {
    const now = new Date("2030-06-15T03:00:00Z");
    const row = (days: number) => ({
      via: "cli" as const,
      action: "roles_changed" as const,
      targetType: "user" as const,
      targetId: null,
      details: { days },
      createdAt: new Date(now.getTime() - days * 86_400_000),
    });
    await db.insert(adminEvents).values([row(366), row(364)]);

    const result = await runRetention(db, { now, send: async () => {} });

    expect(result.adminEvents).toBe(1);
    expect((await all()).items.map((e) => e.details)).toEqual([{ days: 364 }]);
  });
});
