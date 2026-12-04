// Dashboard d'admin, lot 1 : écritures sur les comptes, gardées et journalisées (spec 2026-12-04 § 4.2 et § 4.4).
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { changeRoles, closeAccount, liftAccount, suspendAccount, userIdByEmail } from "@/lib/admin/accounts";
import type { Actor } from "@/lib/admin/events";
import { db } from "@/lib/db/client";
import { adminEvents, sessions, users } from "@/lib/db/schema";
import { insertClub, insertUser } from "./factories";
import { resetDb } from "./helpers";

const CLI: Actor = { via: "cli" };
const REASON = "Spam répété.";

const userRow = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0];
const journal = () =>
  db
    .select({
      via: adminEvents.via,
      actorId: adminEvents.actorId,
      action: adminEvents.action,
      targetType: adminEvents.targetType,
      targetId: adminEvents.targetId,
      details: adminEvents.details,
    })
    .from(adminEvents);
const openSession = (userId: string) =>
  db.insert(sessions).values({ userId, token: randomUUID(), expiresAt: new Date(Date.now() + 86_400_000) });

let adminId: string;
let dashboard: Actor;
beforeEach(async () => {
  await resetDb();
  adminId = (await insertUser({ name: "Amel", globalRole: "admin" })).id;
  dashboard = { via: "dashboard", actorId: adminId };
});

const entry = (action: string, targetId: string, details: Record<string, unknown>) => ({
  via: "dashboard",
  actorId: adminId,
  action,
  targetType: "user",
  targetId,
  details,
});

describe("userIdByEmail", () => {
  it("trouve le compte à cette adresse, sinon null", async () => {
    const leila = await insertUser();
    expect(await userIdByEmail(db, leila.email)).toBe(leila.id);
    expect(await userIdByEmail(db, "personne@example.com")).toBeNull();
  });
});

describe("changeRoles", () => {
  it("change les rôles et journalise les anciennes et nouvelles valeurs", async () => {
    const leila = await insertUser();

    expect(await changeRoles(db, dashboard, leila.id, { globalRole: "moderator" })).toEqual({
      ok: true,
      email: leila.email,
      before: { globalRole: "member", isAnimator: false },
      after: { globalRole: "moderator", isAnimator: false },
    });

    expect(await userRow(leila.id)).toMatchObject({ globalRole: "moderator", isAnimator: false });
    expect(await journal()).toEqual([
      entry("roles_changed", leila.id, {
        before: { globalRole: "member", isAnimator: false },
        after: { globalRole: "moderator", isAnimator: false },
      }),
    ]);
  });

  it("n'écrit pas de ligne quand aucune valeur ne change", async () => {
    const leila = await insertUser({ isAnimator: true });
    expect(await changeRoles(db, dashboard, leila.id, { globalRole: "member", isAnimator: true })).toMatchObject({ ok: true });
    expect(await journal()).toEqual([]);
  });

  it("depuis le dashboard, n'attribue pas le rôle admin", async () => {
    const leila = await insertUser();
    expect(await changeRoles(db, dashboard, leila.id, { globalRole: "admin", isAnimator: true })).toEqual({
      ok: false,
      error: "isAdmin",
    });
    expect(await userRow(leila.id)).toMatchObject({ globalRole: "member", isAnimator: false });
    expect(await journal()).toEqual([]);
  });

  it("la ligne de commande attribue et retire le rôle admin", async () => {
    const leila = await insertUser();
    expect(await changeRoles(db, CLI, leila.id, { globalRole: "admin" })).toMatchObject({ ok: true });
    expect(await changeRoles(db, CLI, adminId, { globalRole: "member" })).toMatchObject({ ok: true });
    expect((await userRow(leila.id)).globalRole).toBe("admin");
    expect((await userRow(adminId)).globalRole).toBe("member");
    expect(await journal()).toMatchObject([
      { via: "cli", actorId: null, action: "roles_changed", targetId: leila.id },
      { via: "cli", actorId: null, action: "roles_changed", targetId: adminId },
    ]);
  });
});

describe("suspendAccount et liftAccount", () => {
  it("suspend avec son motif, ferme les sessions et journalise", async () => {
    const leila = await insertUser({ locale: "ar" });
    await openSession(leila.id);

    expect(await suspendAccount(db, dashboard, leila.id, REASON)).toEqual({
      ok: true,
      user: { id: leila.id, email: leila.email, locale: "ar" },
    });

    expect(await userRow(leila.id)).toMatchObject({ suspensionReason: REASON, suspendedAt: expect.any(Date) });
    expect(await db.select().from(sessions)).toEqual([]);
    expect(await journal()).toEqual([entry("user_suspended", leila.id, { reason: REASON })]);
  });

  it("rétablit et journalise", async () => {
    const leila = await insertUser({ suspendedAt: new Date(), suspensionReason: REASON });

    expect(await liftAccount(db, dashboard, leila.id)).toMatchObject({ ok: true, user: { id: leila.id } });

    expect(await userRow(leila.id)).toMatchObject({ suspendedAt: null, suspensionReason: null });
    expect(await journal()).toEqual([entry("user_unsuspended", leila.id, {})]);
  });

  it("depuis le dashboard, refuse de suspendre un compte déjà suspendu, sans rien changer", async () => {
    const leila = await insertUser({ suspendedAt: new Date(), suspensionReason: "Avant." });
    await openSession(leila.id);
    const before = await userRow(leila.id);

    expect(await suspendAccount(db, dashboard, leila.id, REASON)).toEqual({ ok: false, error: "alreadySuspended" });

    expect(await userRow(leila.id)).toEqual(before);
    expect(await db.select().from(sessions)).toHaveLength(1);
    expect(await journal()).toEqual([]);
  });

  it("depuis le dashboard, refuse de rétablir un compte qui n'est pas suspendu, sans rien changer", async () => {
    const leila = await insertUser();
    const before = await userRow(leila.id);

    expect(await liftAccount(db, dashboard, leila.id)).toEqual({ ok: false, error: "notSuspended" });

    expect(await userRow(leila.id)).toEqual(before);
    expect(await journal()).toEqual([]);
  });

  it("relit la suspension sous verrou : suspendu pendant l'attente, le compte n'est pas suspendu une seconde fois", async () => {
    const leila = await insertUser();
    let pending: Promise<unknown> | undefined;
    await db.transaction(async (tx) => {
      await tx.update(users).set({ suspendedAt: new Date(), suspensionReason: "Avant." }).where(eq(users.id, leila.id));
      pending = suspendAccount(db, dashboard, leila.id, REASON);
      await new Promise((resolve) => setTimeout(resolve, 200));
    });

    expect(await pending).toEqual({ ok: false, error: "alreadySuspended" });
    expect(await userRow(leila.id)).toMatchObject({ suspensionReason: "Avant." });
    expect(await journal()).toEqual([]);
  });

  it("la ligne de commande remplace le motif d'une suspension, et rétablit un compte non suspendu", async () => {
    const leila = await insertUser({ suspendedAt: new Date(), suspensionReason: "Avant." });
    expect(await suspendAccount(db, CLI, leila.id, REASON)).toMatchObject({ ok: true });
    expect(await userRow(leila.id)).toMatchObject({ suspensionReason: REASON });
    expect(await liftAccount(db, CLI, leila.id)).toMatchObject({ ok: true });
    expect(await liftAccount(db, CLI, leila.id)).toMatchObject({ ok: true });
    expect(await journal()).toMatchObject([
      { action: "user_suspended" },
      { action: "user_unsuspended" },
      { action: "user_unsuspended" },
    ]);
  });
});

describe("closeAccount", () => {
  it("supprime le compte et garde l'adresse dans le journal", async () => {
    const leila = await insertUser();

    expect(await closeAccount(db, dashboard, leila.id, REASON)).toMatchObject({ ok: true, user: { email: leila.email } });

    expect(await userRow(leila.id)).toBeUndefined();
    expect(await journal()).toEqual([entry("user_closed", leila.id, { reason: REASON, email: leila.email })]);
  });

  it("refuse le seul animateur d'un club, sans rien écrire", async () => {
    const sami = await insertUser({ isAnimator: true });
    await insertClub({ name: "Les Jasmins", slug: "jasmins", animatorIds: [sami.id] });

    expect(await closeAccount(db, dashboard, sami.id, REASON)).toEqual({
      ok: false,
      error: "lastAnimator",
      clubs: [{ slug: "jasmins", name: "Les Jasmins" }],
    });

    expect(await userRow(sami.id)).toBeDefined();
    expect(await journal()).toEqual([]);
  });
});

const ACTIONS: [string, (actor: Actor, userId: string) => Promise<unknown>][] = [
  ["changeRoles", (actor, id) => changeRoles(db, actor, id, { isAnimator: true })],
  ["suspendAccount", (actor, id) => suspendAccount(db, actor, id, REASON)],
  ["liftAccount", (actor, id) => liftAccount(db, actor, id)],
  ["closeAccount", (actor, id) => closeAccount(db, actor, id, REASON)],
];

describe.each(ACTIONS)("gardes de %s", (name, act) => {
  it("depuis le dashboard, ne touche pas un compte admin, le sien compris", async () => {
    const other = await insertUser({ globalRole: "admin", suspendedAt: new Date(), suspensionReason: "Avant." });
    await openSession(other.id);
    const before = [await userRow(adminId), await userRow(other.id)];

    expect(await act(dashboard, adminId)).toEqual({ ok: false, error: "isAdmin" });
    expect(await act(dashboard, other.id)).toEqual({ ok: false, error: "isAdmin" });

    expect([await userRow(adminId), await userRow(other.id)]).toEqual(before);
    expect(await db.select().from(sessions)).toHaveLength(1);
    expect(await journal()).toEqual([]);
  });

  it("la ligne de commande agit sur un admin", async () => {
    const other = await insertUser({ globalRole: "admin" });
    expect(await act(CLI, other.id)).toMatchObject({ ok: true });
    expect(await journal()).toMatchObject([{ via: "cli", actorId: null, targetId: other.id }]);
  });

  it("répond notFound pour un identifiant inconnu", async () => {
    expect(await act(dashboard, randomUUID())).toEqual({ ok: false, error: "notFound" });
    expect(await journal()).toEqual([]);
  });

  it("annule l'action si le journal ne peut pas être écrit", async () => {
    // Un compte déjà suspendu ne peut pas l'être de nouveau depuis le dashboard.
    const leila = await insertUser(name === "suspendAccount" ? {} : { suspendedAt: new Date(), suspensionReason: "Avant." });
    await openSession(leila.id);
    const before = await userRow(leila.id);

    // Acteur sans compte : la clé étrangère du journal refuse la ligne.
    await expect(act({ via: "dashboard", actorId: randomUUID() }, leila.id)).rejects.toThrow();

    expect(await userRow(leila.id)).toEqual(before);
    expect(await db.select().from(sessions)).toHaveLength(1);
  });

  it("relit le rôle sous verrou : un compte promu admin pendant l'attente est refusé", async () => {
    const leila = await insertUser();
    let pending: Promise<unknown> | undefined;
    await db.transaction(async (tx) => {
      await tx.update(users).set({ globalRole: "admin" }).where(eq(users.id, leila.id));
      pending = act(dashboard, leila.id);
      // Le temps que l'action atteigne le verrou, avant la validation de la promotion.
      await new Promise((resolve) => setTimeout(resolve, 200));
    });

    expect(await pending).toEqual({ ok: false, error: "isAdmin" });
    expect(await userRow(leila.id)).toMatchObject({ globalRole: "admin", isAnimator: false, suspendedAt: null });
    expect(await journal()).toEqual([]);
  });
});
