// Dashboard d'admin, lot 1 : les Server Actions sur les comptes (spec 2026-12-04 § 4.2 et § 4.3 ; le serveur refuse).
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fr from "../../messages/fr.json";
import { REASON_MAX } from "@/lib/account/sanctions";
import type { AdminFormState } from "@/app/actions/admin";
import { toCurrentUser, type CurrentUser } from "@/lib/auth/types";
import { db } from "@/lib/db/client";
import { adminEvents, users } from "@/lib/db/schema";
import { readOutbox } from "@/lib/mail/transport";
import { isolate } from "@/lib/text/isolate";
import { insertClub, insertUser } from "./factories";
import { resetDb } from "./helpers";

const session = vi.hoisted(() => ({ user: null as CurrentUser | null, startedAt: null as Date | null }));
const signOut = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("@/lib/session", () => ({
  getCurrentUser: async () => session.user,
  sessionStartedAt: async () => session.startedAt,
}));
vi.mock("@/lib/auth/auth", () => ({ getAuth: () => ({ api: { signOut } }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  RedirectType: { push: "push", replace: "replace" },
}));
// Les messages sont rendus sous la forme de leur clé, suivie de leurs valeurs ; chacun est aussi formaté
// avec le vrai texte français, pour qu'une clé ou une valeur manquante fasse échouer le test.
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: "admin.errors" | "admin.done") => {
    const real = createTranslator({
      locale: "fr",
      messages: fr,
      namespace,
      onError: (error) => {
        throw error;
      },
    });
    return (key: string, values?: Record<string, string>) => {
      real(key as never, values as never);
      // Les valeurs ne sont montrées que si le message les emploie.
      return String(real.raw(key as never)).includes("{") ? `${key} ${JSON.stringify(values)}` : key;
    };
  },
  getLocale: async () => "fr",
}));

const { closeAction, liftAction, reconnectAction, setRolesAction, suspendAction } = await import("@/app/actions/admin");

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "ghnaya-admin-"));
  process.env.MAIL_TRANSPORT = "outbox";
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

const INITIAL: AdminFormState = { error: null, done: null, reauth: false, attempt: 0 };
const REASON = "Spam répété.";

type Action = (userId: string, previous: AdminFormState, formData: FormData) => Promise<AdminFormState>;

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

async function run(action: Action, userId: string, fields: Record<string, string> = {}) {
  try {
    return { state: await action(userId, INITIAL, form(fields)) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "NOT_FOUND") return { notFound: true };
    const match = /^REDIRECT (.+)$/.exec(message);
    if (!match) throw error;
    return { redirect: match[1] };
  }
}

const userRow = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0];
const journal = () => db.select().from(adminEvents);
const hoursAgo = (n: number) => new Date(Date.now() - n * 3_600_000);

async function signIn(userId: string): Promise<void> {
  session.user = toCurrentUser(await userRow(userId), []);
  session.startedAt = new Date();
}

let admin: { id: string; email: string };
let leila: { id: string; email: string };
let outbox = 0;

beforeEach(async () => {
  await resetDb();
  // Une boîte neuve par test : les adresses des fabriques ne se répètent pas, mais « rien n'est parti » se lit sûrement.
  process.env.OUTBOX_DIR = join(dir, String((outbox += 1)));
  admin = await insertUser({ name: "Amel", globalRole: "admin" });
  leila = await insertUser({ name: "Leïla" });
  await signIn(admin.id);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const ACTIONS: { name: string; action: Action; fields: (email: string) => Record<string, string> }[] = [
  { name: "setRolesAction", action: setRolesAction, fields: () => ({ moderator: "on", animator: "on" }) },
  { name: "suspendAction", action: suspendAction, fields: () => ({ reason: REASON }) },
  { name: "liftAction", action: liftAction, fields: () => ({}) },
  { name: "closeAction", action: closeAction, fields: (email) => ({ reason: REASON, email }) },
];

describe.each(ACTIONS)("$name : refus", ({ action, fields }) => {
  async function untouched(target: { id: string; email: string }, attempt: () => Promise<void>) {
    const before = await userRow(target.id);
    await attempt();
    expect(await userRow(target.id)).toEqual(before);
    expect(await journal()).toEqual([]);
    expect(await readOutbox(target.email)).toBeNull();
  }

  it("renvoie un visiteur à la connexion", async () => {
    session.user = null;
    session.startedAt = null;
    await untouched(leila, async () => {
      expect(await run(action, leila.id, fields(leila.email))).toEqual({
        redirect: `/connexion?retour=/admin/comptes/${leila.id}`,
      });
    });
  });

  it("répond introuvable à un modérateur", async () => {
    await signIn((await insertUser({ globalRole: "moderator" })).id);
    await untouched(leila, async () => {
      expect(await run(action, leila.id, fields(leila.email))).toEqual({ notFound: true });
    });
  });

  it("demande une reconnexion pour une session ouverte il y a 2 h", async () => {
    session.startedAt = hoursAgo(2);
    await untouched(leila, async () => {
      expect(await run(action, leila.id, fields(leila.email))).toEqual({
        state: { error: null, done: null, reauth: true, attempt: 1 },
      });
    });
  });

  it("refuse un compte admin, un autre comme le sien", async () => {
    const other = await insertUser({ globalRole: "admin" });
    for (const target of [other, admin]) {
      await untouched(target, async () => {
        expect(await run(action, target.id, fields(target.email))).toEqual({
          state: { error: "isAdmin", done: null, reauth: false, attempt: 1 },
        });
      });
    }
  });

  it("répond introuvable pour un identifiant mal formé, inconnu ou qui n'est pas une chaîne", async () => {
    for (const id of ["pas-un-uuid", randomUUID(), [leila.id] as unknown as string]) {
      await untouched(leila, async () => {
        expect(await run(action, id, fields(leila.email))).toEqual({ notFound: true });
      });
    }
  });
});

const done = (message: string) => ({ state: { error: null, done: message, reauth: false, attempt: 1 } });
const error = (message: string) => ({ state: { error: message, done: null, reauth: false, attempt: 1 } });
const event = (action: string, details: Record<string, unknown>) => [
  expect.objectContaining({ via: "dashboard", actorId: admin.id, action, targetType: "user", targetId: leila.id, details }),
];
/** Un dossier d'envoi impossible à créer : chaque e-mail échoue. */
async function breakMail() {
  const file = join(dir, "occupe");
  await writeFile(file, "");
  process.env.OUTBOX_DIR = join(file, "boite");
  return vi.spyOn(console, "error").mockImplementation(() => {});
}
const mailFailure = () => JSON.stringify({ event: "admin_mail_failed", userId: leila.id });

describe("setRolesAction", () => {
  it("donne puis retire les rôles d'après les cases cochées, et journalise", async () => {
    expect(await run(setRolesAction, leila.id, { moderator: "on", animator: "on" })).toEqual(done("rolesSaved"));
    expect(await userRow(leila.id)).toMatchObject({ globalRole: "moderator", isAnimator: true });
    expect(await journal()).toEqual(
      event("roles_changed", {
        before: { globalRole: "member", isAnimator: false },
        after: { globalRole: "moderator", isAnimator: true },
      }),
    );
    expect(await run(setRolesAction, leila.id)).toEqual(done("rolesSaved"));
    expect(await userRow(leila.id)).toMatchObject({ globalRole: "member", isAnimator: false });
    expect(await readOutbox(leila.email)).toBeNull();
  });

  it("ne rend jamais admin, quoi que contienne le formulaire", async () => {
    await run(setRolesAction, leila.id, { moderator: "admin", role: "admin", globalRole: "admin" });
    expect(await userRow(leila.id)).toMatchObject({ globalRole: "moderator" });
  });

  it("retirer « animateur » à un compte encore dans plusieurs clubs le signale, avec leurs noms", async () => {
    const sami = await insertUser({ isAnimator: true });
    const other = await insertUser({ isAnimator: true });
    await insertClub({ name: "Les Jasmins", animatorIds: [other.id], memberIds: [sami.id] });
    await insertClub({ name: "Malouf Sfax", animatorIds: [other.id], memberIds: [sami.id] });
    const result = await run(setRolesAction, sami.id);
    const message = result.state?.done ?? "";
    expect(message.startsWith("rolesSaved animatorClubs ")).toBe(true);
    expect(message).toContain('"count":"2"');
    expect(message).toContain(isolate("Les Jasmins"));
    expect(message).toContain(isolate("Malouf Sfax"));
    // Le rôle déjà retiré, l'enregistrer de nouveau ne répète pas l'avertissement.
    expect(await run(setRolesAction, sami.id)).toEqual(done("rolesSaved"));
  });
});

describe("suspendAction", () => {
  it("suspend avec le motif nettoyé, journalise et envoie l'e-mail", async () => {
    expect(await run(suspendAction, leila.id, { reason: `  ${REASON}\r\n` })).toEqual(done("suspended"));
    expect(await userRow(leila.id)).toMatchObject({ suspensionReason: REASON, suspendedAt: expect.any(Date) });
    expect(await journal()).toEqual(event("user_suspended", { reason: REASON }));
    expect((await readOutbox(leila.email))?.text).toContain(REASON);
  });

  it("exige un motif, de REASON_MAX caractères au plus", async () => {
    expect(await run(suspendAction, leila.id)).toEqual(error("reasonRequired"));
    expect(await run(suspendAction, leila.id, { reason: " \r\n " })).toEqual(error("reasonRequired"));
    expect(await run(suspendAction, leila.id, { reason: "a".repeat(REASON_MAX + 1) })).toEqual(
      error(`reasonTooLong {"max":"${REASON_MAX}"}`),
    );
    expect(await userRow(leila.id)).toMatchObject({ suspendedAt: null });
    expect(await journal()).toEqual([]);
    expect(await readOutbox(leila.email)).toBeNull();
    // Le navigateur envoie des fins de ligne \r\n, comptées pour un caractère dans le champ.
    const longest = `${"a".repeat(REASON_MAX - 2)}\r\nb`;
    expect(await run(suspendAction, leila.id, { reason: longest })).toEqual(done("suspended"));
  });

  it("refuse un compte déjà suspendu : ni écriture, ni journal, ni e-mail", async () => {
    await db.update(users).set({ suspendedAt: new Date(), suspensionReason: "Avant." }).where(eq(users.id, leila.id));
    const before = await userRow(leila.id);
    expect(await run(suspendAction, leila.id, { reason: REASON })).toEqual(error("alreadySuspended"));
    expect(await userRow(leila.id)).toEqual(before);
    expect(await journal()).toEqual([]);
    expect(await readOutbox(leila.email)).toBeNull();
  });

  it("reste faite quand l'e-mail ne part pas, et le dit", async () => {
    const log = await breakMail();
    expect(await run(suspendAction, leila.id, { reason: REASON })).toEqual(done("suspended mailFailed"));
    expect(await userRow(leila.id)).toMatchObject({ suspensionReason: REASON });
    expect(log).toHaveBeenCalledWith(mailFailure());
  });
});

describe("liftAction", () => {
  beforeEach(async () => {
    await db.update(users).set({ suspendedAt: new Date(), suspensionReason: REASON }).where(eq(users.id, leila.id));
  });

  it("rétablit, journalise et envoie l'e-mail", async () => {
    expect(await run(liftAction, leila.id)).toEqual(done("lifted"));
    expect(await userRow(leila.id)).toMatchObject({ suspendedAt: null, suspensionReason: null });
    expect(await journal()).toEqual(event("user_unsuspended", {}));
    expect(await readOutbox(leila.email)).not.toBeNull();
  });

  it("refuse un compte qui n'est pas suspendu : ni écriture, ni journal, ni e-mail", async () => {
    const sami = await insertUser();
    const before = await userRow(sami.id);
    expect(await run(liftAction, sami.id)).toEqual(error("notSuspended"));
    expect(await userRow(sami.id)).toEqual(before);
    expect(await journal()).toEqual([]);
    expect(await readOutbox(sami.email)).toBeNull();
  });

  it("reste faite quand l'e-mail ne part pas, et le dit", async () => {
    const log = await breakMail();
    expect(await run(liftAction, leila.id)).toEqual(done("lifted mailFailed"));
    expect(await userRow(leila.id)).toMatchObject({ suspendedAt: null });
    expect(log).toHaveBeenCalledWith(mailFailure());
  });
});

describe("closeAction", () => {
  it("ferme le compte, journalise, envoie l'e-mail et revient à la liste", async () => {
    const typed = `  ${leila.email.toUpperCase()} `;
    expect(await run(closeAction, leila.id, { reason: REASON, email: typed })).toEqual({
      redirect: "/admin/comptes?statut=closed",
    });
    expect(await userRow(leila.id)).toBeUndefined();
    expect(await journal()).toEqual(event("user_closed", { reason: REASON, email: leila.email }));
    expect((await readOutbox(leila.email))?.text).toContain(REASON);
  });

  it("exige un motif et l'adresse retapée", async () => {
    expect(await run(closeAction, leila.id, { email: leila.email })).toEqual(error("reasonRequired"));
    expect(await run(closeAction, leila.id, { reason: "a".repeat(REASON_MAX + 1), email: leila.email })).toEqual(
      error(`reasonTooLong {"max":"${REASON_MAX}"}`),
    );
    for (const email of ["", admin.email, `x${leila.email}`]) {
      expect(await run(closeAction, leila.id, { reason: REASON, email })).toEqual(error("emailMismatch"));
    }
    expect(await run(closeAction, leila.id, { reason: REASON })).toEqual(error("emailMismatch"));
    expect(await userRow(leila.id)).toBeDefined();
    expect(await journal()).toEqual([]);
    expect(await readOutbox(leila.email)).toBeNull();
  });

  it("refuse le seul animateur d'un club, en le nommant", async () => {
    await insertClub({ name: "Les Jasmins", animatorIds: [leila.id] });
    expect(await run(closeAction, leila.id, { reason: REASON, email: leila.email })).toEqual(
      error(`lastAnimator ${JSON.stringify({ clubs: isolate("Les Jasmins") })}`),
    );
    expect(await userRow(leila.id)).toBeDefined();
    expect(await journal()).toEqual([]);
    expect(await readOutbox(leila.email)).toBeNull();
  });

  it("reste faite quand l'e-mail ne part pas, et la liste le dit", async () => {
    const log = await breakMail();
    expect(await run(closeAction, leila.id, { reason: REASON, email: leila.email })).toEqual({
      redirect: "/admin/comptes?statut=closedNoMail",
    });
    expect(await userRow(leila.id)).toBeUndefined();
    expect(log).toHaveBeenCalledWith(mailFailure());
  });
});

describe("reconnectAction", () => {
  beforeEach(() => signOut.mockClear());

  const reconnect = (retour: string) => reconnectAction(retour).catch((e: Error) => e.message);

  it("déconnecte puis renvoie à la connexion, avec un retour interne seulement", async () => {
    expect(await reconnect(`/admin/comptes/${leila.id}`)).toBe(`REDIRECT /connexion?retour=/admin/comptes/${leila.id}`);
    expect(await reconnect("https://site-pirate.example")).toBe("REDIRECT /connexion?retour=/");
    expect(signOut).toHaveBeenCalledTimes(2);
  });

  it("ne sert qu'aux admins", async () => {
    await signIn(leila.id);
    expect(await reconnect("/admin/comptes")).toBe("NOT_FOUND");
    expect(signOut).not.toHaveBeenCalled();
  });
});
