// Dashboard d'admin, lot 2 : les écritures en lot sur les chansons (spec 2026-12-04 § 5.4), une ligne au journal.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "@/lib/admin/events";
import { bulkSongs } from "@/lib/admin/songs";
import { db } from "@/lib/db/client";
import { adminEvents, songs } from "@/lib/db/schema";
import { insertSong, insertUser } from "./factories";
import { resetDb } from "./helpers";

const REASON = "Retrait demandé par les ayants droit.";
const OLD = new Date("2020-01-01T00:00:00Z");

let actor: Actor;
let actorId: string;
/** Deux publiées (en tunisien et en égyptien) et une retirée par la ligne de commande. */
let tunisian: string;
let egyptian: string;
let removed: string;

beforeEach(async () => {
  await resetDb();
  actorId = (await insertUser({ globalRole: "admin" })).id;
  actor = { via: "dashboard", actorId };
  tunisian = await insertSong("Tunisienne");
  egyptian = await insertSong("Égyptienne");
  removed = await insertSong("Retirée");
  await db.update(songs).set({ dialect: "tn", updatedAt: OLD });
  await db.update(songs).set({ dialect: "eg" }).where(eq(songs.id, egyptian));
  await db.update(songs).set({ status: "removed", removedReason: "Avant.", removedByBulk: true }).where(eq(songs.id, removed));
});

const row = async (id: string) => (await db.select().from(songs).where(eq(songs.id, id)))[0];
const rows = () => db.select().from(songs).orderBy(songs.id);
const journal = () => db.select().from(adminEvents);

/** La seule ligne du journal : sans cible unique, les chansons changées dans `details`. */
async function expectLine(action: string, changed: string[], details: Record<string, unknown> = {}) {
  const lines = await journal();
  expect(lines).toEqual([
    expect.objectContaining({ via: "dashboard", actorId, action, targetType: "song", targetId: null }),
  ]);
  const { songIds, ...rest } = lines[0].details as { songIds: string[] };
  expect([...songIds].sort()).toEqual([...changed].sort());
  expect(rest).toEqual({ count: changed.length, ...details });
}

/** Les identifiants ignorés ne sont pas touchés, pas même leur date. */
const all = () => [tunisian, egyptian, removed, randomUUID()];

describe("bulkSongs", () => {
  it("change le dialecte des chansons publiées qui en ont un autre, et les protège des imports", async () => {
    const untouched = [await row(egyptian), await row(removed)];
    expect(await bulkSongs(db, actor, { action: "dialect", ids: all(), dialect: "eg" })).toEqual({
      changed: [tunisian],
      ignored: 3,
    });
    const changed = await row(tunisian);
    expect(changed).toMatchObject({ dialect: "eg", importLocked: true, status: "published" });
    expect(changed.updatedAt.getTime()).toBeGreaterThan(OLD.getTime());
    expect([await row(egyptian), await row(removed)]).toEqual(untouched);
    await expectLine("songs_dialect_changed", [tunisian], { dialect: "eg" });
  });

  it("retire les chansons publiées comme un retrait à l'unité", async () => {
    const untouched = await row(removed);
    const { changed, ignored } = await bulkSongs(db, actor, { action: "remove", ids: all(), reason: REASON });
    expect([changed.sort(), ignored]).toEqual([[tunisian, egyptian].sort(), 2]);
    for (const id of [tunisian, egyptian]) {
      const song = await row(id);
      expect(song).toMatchObject({ status: "removed", removedReason: REASON, removedByBulk: false, importLocked: true });
      expect(song.updatedAt.getTime()).toBeGreaterThan(OLD.getTime());
    }
    expect(await row(removed)).toEqual(untouched);
    await expectLine("songs_removed", [tunisian, egyptian], { reason: REASON });
  });

  it("rétablit les chansons retirées, motif effacé", async () => {
    await db.update(songs).set({ importLocked: true }).where(eq(songs.id, removed));
    const untouched = [await row(tunisian), await row(egyptian)];
    expect(await bulkSongs(db, actor, { action: "restore", ids: all() })).toEqual({ changed: [removed], ignored: 3 });
    const song = await row(removed);
    expect(song).toMatchObject({ status: "published", removedReason: null, removedByBulk: false, importLocked: true });
    expect(song.updatedAt.getTime()).toBeGreaterThan(OLD.getTime());
    expect([await row(tunisian), await row(egyptian)]).toEqual(untouched);
    await expectLine("songs_restored", [removed]);
  });

  it.each([
    ["dialect", () => ({ action: "dialect" as const, ids: [egyptian, removed], dialect: "eg" as const })],
    ["remove", () => ({ action: "remove" as const, ids: [removed, randomUUID()], reason: REASON })],
    ["restore", () => ({ action: "restore" as const, ids: [tunisian, egyptian] })],
  ])("%s : rien à changer, rien d'écrit ni de journalisé", async (_, input) => {
    const before = await rows();
    expect(await bulkSongs(db, actor, input())).toEqual({ changed: [], ignored: 2 });
    expect(await rows()).toEqual(before);
    expect(await journal()).toEqual([]);
  });

  it("ne change rien si la trace ne peut pas être écrite", async () => {
    const before = await rows();
    const ghost: Actor = { via: "dashboard", actorId: randomUUID() };
    await expect(bulkSongs(db, ghost, { action: "remove", ids: [tunisian], reason: REASON })).rejects.toThrow();
    expect(await rows()).toEqual(before);
  });
});
