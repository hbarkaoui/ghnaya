// Dashboard d'admin, lot 1 : la « connexion récente » date de l'ouverture de la session, pas de sa prolongation.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getAuth } from "@/lib/auth/auth";
import { db } from "@/lib/db/client";
import { sessions } from "@/lib/db/schema";
import { readOutbox } from "@/lib/mail/transport";
import { insertUser } from "./factories";
import { resetDb } from "./helpers";

const request = vi.hoisted(() => ({ cookie: "" }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(request.cookie ? { cookie: request.cookie } : {}),
  cookies: async () => ({ set: () => {} }),
}));

const { getCurrentUser, sessionStartedAt } = await import("@/lib/session");

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "ghnaya-session-"));
  process.env.MAIL_TRANSPORT = "outbox";
  process.env.OUTBOX_DIR = dir;
  await resetDb();
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("sessionStartedAt", () => {
  it("est nul pour un visiteur", async () => {
    expect(await sessionStartedAt()).toBeNull();
  });

  it("garde la date d'ouverture d'une session prolongée à l'usage", async () => {
    const amel = await insertUser({ email: "amel.session@example.com" });
    await getAuth().api.signInMagicLink({ body: { email: amel.email }, headers: new Headers() });
    const token = new URL((await readOutbox(amel.email))!.link!).searchParams.get("token")!;
    const response = await getAuth().api.magicLinkVerify({ query: { token }, headers: new Headers(), asResponse: true });
    request.cookie = response.headers
      .getSetCookie()
      .map((cookie) => cookie.split(";")[0])
      .join("; ");

    const createdAt = new Date(Date.now() - 2 * 3_600_000);
    // Expiration proche : la lecture suivante prolonge la session.
    const expiresAt = new Date(Date.now() + 86_400_000);
    await db.update(sessions).set({ createdAt, updatedAt: createdAt, expiresAt }).where(eq(sessions.userId, amel.id));

    expect(await getCurrentUser()).toMatchObject({ id: amel.id });
    const [row] = await db.select().from(sessions).where(eq(sessions.userId, amel.id));
    expect(row.expiresAt.getTime()).toBeGreaterThan(expiresAt.getTime());
    expect(await sessionStartedAt()).toEqual(createdAt);
  });
});
