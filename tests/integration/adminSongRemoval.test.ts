// Dashboard d'admin, lot 2 : retirer et rétablir une chanson (spec 2026-12-04 § 5.3), avec trace au journal.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "@/lib/admin/events";
import { removeSong, restoreSongByAdmin } from "@/lib/admin/songs";
import { db } from "@/lib/db/client";
import { adminEvents, reports, songs } from "@/lib/db/schema";
import { runBulk } from "@/lib/moderation/bulk";
import { seedFixtures } from "../fixtures/seed";
import { insertReport, insertUser } from "./factories";
import { resetDb } from "./helpers";

const REASON = "Retrait demandé par les ayants droit.";

let songId: string;
let actor: Actor;
let actorId: string;

beforeEach(async () => {
  await resetDb();
  songId = (await seedFixtures(db)).get("s-sidi-mansour")!;
  actorId = (await insertUser({ globalRole: "admin" })).id;
  actor = { via: "dashboard", actorId };
});

const songRow = async () => (await db.select().from(songs).where(eq(songs.id, songId)))[0];
const journal = () => db.select().from(adminEvents).orderBy(adminEvents.createdAt);
const line = (action: string, details: Record<string, unknown>) =>
  expect.objectContaining({ via: "dashboard", actorId, action, targetType: "song", targetId: songId, details });
/** Un auteur inconnu : la ligne du journal est refusée par la base. */
const ghost = (): Actor => ({ via: "dashboard", actorId: randomUUID() });

describe("removeSong", () => {
  it("retire la chanson, protégée des imports, journalise et laisse les signalements ouverts", async () => {
    const reportId = await insertReport({ songId });
    expect(await removeSong(db, actor, songId, REASON)).toBe("removed");
    expect(await songRow()).toMatchObject({
      status: "removed",
      removedReason: REASON,
      importLocked: true,
      removedByBulk: false,
    });
    expect(await journal()).toEqual([line("songs_removed", { reason: REASON })]);
    const [report] = await db.select().from(reports).where(eq(reports.id, reportId));
    expect(report.status).toBe("open");
  });

  it("refuse un second retrait, sans seconde trace ni motif réécrit", async () => {
    await removeSong(db, actor, songId, REASON);
    expect(await removeSong(db, actor, songId, "Autre motif.")).toBe("notPublished");
    expect((await songRow()).removedReason).toBe(REASON);
    expect(await journal()).toHaveLength(1);
  });

  it("répond introuvable pour une chanson inconnue, sans trace", async () => {
    expect(await removeSong(db, actor, randomUUID(), REASON)).toBe("notFound");
    expect(await journal()).toEqual([]);
  });

  it("n'est pas annulé par le rétablissement en masse, même avec le même motif", async () => {
    const { source } = await songRow();
    await removeSong(db, actor, songId, REASON);
    expect(await runBulk(db, { source, reason: REASON, artistId: null, dryRun: false, restore: true })).toBe(0);
    expect((await songRow()).status).toBe("removed");
  });

  it("ne retire rien si la trace ne peut pas être écrite", async () => {
    await expect(removeSong(db, ghost(), songId, REASON)).rejects.toThrow();
    expect((await songRow()).status).toBe("published");
  });
});

describe("restoreSongByAdmin", () => {
  it("rétablit la chanson, garde le verrou d'import et journalise", async () => {
    await removeSong(db, actor, songId, REASON);
    expect(await restoreSongByAdmin(db, actor, songId)).toBe("restored");
    expect(await songRow()).toMatchObject({ status: "published", removedReason: null, importLocked: true });
    expect(await journal()).toEqual([line("songs_removed", { reason: REASON }), line("songs_restored", {})]);
  });

  it("refuse une chanson publiée, sans trace", async () => {
    expect(await restoreSongByAdmin(db, actor, songId)).toBe("notRemoved");
    expect(await journal()).toEqual([]);
  });

  it("ne rétablit rien si la trace ne peut pas être écrite", async () => {
    await removeSong(db, actor, songId, REASON);
    await expect(restoreSongByAdmin(db, ghost(), songId)).rejects.toThrow();
    expect((await songRow()).status).toBe("removed");
  });
});
