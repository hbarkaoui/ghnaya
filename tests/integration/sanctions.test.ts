// Sanctions et retraits annoncés dans les conditions d'utilisation (« Signalements, retraits et recours »).
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeUser, liftSuspension, suspendUser } from "@/lib/account/sanctions";
import { getAuth } from "@/lib/auth/auth";
import { db } from "@/lib/db/client";
import { sessions, songRevisions, users } from "@/lib/db/schema";
import type { MailMessage } from "@/lib/mail/transport";
import { readOutbox } from "@/lib/mail/transport";
import { notifySongRemoved } from "@/lib/moderation/removalNotice";
import { approveRevision } from "@/lib/moderation/revisionWrite";
import { insertClub, insertRevision, insertSong, insertUser } from "./factories";
import { resetDb } from "./helpers";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "ghnaya-sanctions-"));
  process.env.MAIL_TRANSPORT = "outbox";
  process.env.OUTBOX_DIR = dir;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function userRow(id: string) {
  const [row] = await db.select().from(users).where(eq(users.id, id));
  return row;
}

function mailbox() {
  const sent: MailMessage[] = [];
  return { sent, send: async (message: MailMessage) => void sent.push(message) };
}

describe("suspension et fermeture d'un compte", () => {
  beforeEach(resetDb);

  it("suspend le compte, avec son motif, et ferme ses sessions", async () => {
    const leila = await insertUser();
    await db.insert(sessions).values({ userId: leila.id, token: "ouverte", expiresAt: new Date(Date.now() + 86_400_000) });

    expect(await suspendUser(db, leila.email, "Spam répété.")).toMatchObject({ id: leila.id, email: leila.email });

    expect(await userRow(leila.id)).toMatchObject({ suspensionReason: "Spam répété." });
    expect((await userRow(leila.id)).suspendedAt).toBeInstanceOf(Date);
    expect(await db.select().from(sessions)).toHaveLength(0);
    expect(await suspendUser(db, "personne@example.com", "x")).toBeNull();
  });

  it("un compte suspendu ne peut plus se connecter, puis le peut une fois rétabli", async () => {
    const leila = await insertUser({ email: "leila.suspendue@example.com", emailVerified: true });
    await suspendUser(db, leila.email, "Spam répété.");

    const signIn = async () => {
      await getAuth().api.signInMagicLink({ body: { email: leila.email }, headers: new Headers() });
      const token = new URL((await readOutbox(leila.email))!.link!).searchParams.get("token")!;
      return getAuth().api.magicLinkVerify({ query: { token }, headers: new Headers() }).catch(() => null);
    };

    await signIn();
    expect(await db.select().from(sessions).where(eq(sessions.userId, leila.id))).toHaveLength(0);

    await liftSuspension(db, leila.email);
    expect(await userRow(leila.id)).toMatchObject({ suspendedAt: null, suspensionReason: null });
    await signIn();
    expect(await db.select().from(sessions).where(eq(sessions.userId, leila.id))).toHaveLength(1);
  });

  it("ferme le compte, sauf s'il est le seul animateur d'un club", async () => {
    const leila = await insertUser();
    const sami = await insertUser({ isAnimator: true });
    await insertClub({ name: "Les Jasmins", animatorIds: [sami.id] });

    expect((await closeUser(db, leila.email))?.result).toEqual({ ok: true });
    expect(await userRow(leila.id)).toBeUndefined();
    expect((await closeUser(db, sami.email))?.result).toMatchObject({ ok: false, reason: "last-animator" });
    expect(await userRow(sami.id)).toBeDefined();
    expect(await closeUser(db, "personne@example.com")).toBeNull();
  });
});

describe("contributeurs prévenus d'un retrait", () => {
  beforeEach(resetDb);

  it("prévient l'auteur d'un ajout et celui d'une correction acceptés, pas les autres", async () => {
    const [leila, sami, nour, rania] = await Promise.all([
      insertUser({ locale: "ar" }),
      insertUser(),
      insertUser(),
      insertUser({ globalRole: "moderator" }),
    ]);
    const addition = await insertRevision({ authorId: leila.id });
    const approved = await approveRevision(db, { revisionId: addition, reviewerId: rania.id, note: null });
    if (!approved.ok) throw new Error(approved.error);
    const songId = approved.songId;

    const correction = await insertRevision({ authorId: sami.id, songId });
    await approveRevision(db, { revisionId: correction, reviewerId: rania.id, note: null });
    await insertRevision({ authorId: nour.id, songId }); // en attente : pas prévenu
    await approveRevision(db, { revisionId: await insertRevision({ authorId: nour.id, songId: await insertSong("Autre") }), reviewerId: rania.id, note: null });

    const [link] = await db.select().from(songRevisions).where(eq(songRevisions.id, addition));
    expect(link.publishedSongId).toBe(songId);
    expect(link.songId).toBeNull();

    const box = mailbox();
    expect(await notifySongRemoved(db, { songId, reason: "Droits d'auteur : demande de l'éditeur." }, box.send)).toEqual({
      sent: 2,
      failed: 0,
    });
    expect(box.sent.map((m) => m.to).sort()).toEqual([leila.email, sami.email].sort());
    const toLeila = box.sent.find((m) => m.to === leila.email)!;
    expect(toLeila.html).toContain('dir="rtl"');
    expect(toLeila.text).toContain("لاموني اللي غاروا مني");
    expect(toLeila.text).toContain("Droits d'auteur : demande de l'éditeur.");
  });

  it("un envoi raté ne fait pas échouer le retrait", async () => {
    const [leila, rania] = await Promise.all([insertUser(), insertUser({ globalRole: "moderator" })]);
    const approved = await approveRevision(db, {
      revisionId: await insertRevision({ authorId: leila.id }),
      reviewerId: rania.id,
      note: null,
    });
    if (!approved.ok) throw new Error(approved.error);

    const failing = async () => {
      throw new Error("SMTP indisponible");
    };
    expect(await notifySongRemoved(db, { songId: approved.songId, reason: "Spam." }, failing)).toEqual({ sent: 0, failed: 1 });
  });
});
