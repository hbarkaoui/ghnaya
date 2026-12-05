// L'action « Garder celle-ci » de la fusion des doublons (spec 2026-12-05 § 1) : le serveur vérifie le droit.
import { eq } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import fr from "../../messages/fr.json";
import { mergeArtists } from "@/lib/admin/artists";
import { toCurrentUser, type CurrentUser } from "@/lib/auth/types";
import { upsertArtist } from "@/lib/catalog/artists";
import { db } from "@/lib/db/client";
import { adminEvents, songs, users } from "@/lib/db/schema";
import { importSong, insertRevision, insertUser } from "./factories";
import { resetDb } from "./helpers";

const session = vi.hoisted(() => ({ user: null as CurrentUser | null }));
vi.mock("@/lib/session", () => ({ getCurrentUser: async () => session.user }));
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
// Les messages sont rendus sous la forme de leur clé ; chacun est aussi formaté avec le vrai texte français.
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: "admin.songs") => {
    const real = createTranslator({
      locale: "fr",
      messages: fr,
      namespace,
      onError: (error) => {
        throw error;
      },
    });
    return (key: string) => {
      real(key as never);
      return key;
    };
  },
  getLocale: async () => "fr",
}));

const { mergeSongsAction } = await import("@/app/actions/adminSongs");

let artistId: string;
let kept: string;
let other: string;
let adminId: string;

async function signIn(userId: string): Promise<void> {
  const [row] = await db.select().from(users).where(eq(users.id, userId));
  session.user = toCurrentUser(row, []);
}

beforeEach(async () => {
  await resetDb();
  adminId = (await insertUser({ globalRole: "admin" })).id;
  await signIn(adminId);
  const a = await upsertArtist(db, { nameLatin: "Saber Al Robaii" });
  const b = await upsertArtist(db, { nameLatin: "Saber Rebai" });
  artistId = a.id;
  kept = await importSong([a], "Sidi Mansour");
  other = await importSong([b], "Sidi Mansour");
  await mergeArtists(db, { via: "dashboard", actorId: adminId }, { keepId: a.id, mergedId: b.id });
});

/** L'état renvoyé au formulaire, l'adresse de la redirection, ou « introuvable ». */
async function merge(keepId: unknown, otherIds: unknown, page: unknown = null) {
  try {
    return { state: await mergeSongsAction(keepId as string, otherIds as string[], page as number | null, null as never, new FormData()) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "NOT_FOUND") return { notFound: true };
    const match = /^REDIRECT (.+)$/.exec(message);
    if (!match) throw error;
    return { redirect: match[1] };
  }
}

const statuses = async () =>
  (await db.select({ id: songs.id, status: songs.status }).from(songs)).filter((s) => s.status === "removed").length;
const journal = () => db.select().from(adminEvents).where(eq(adminEvents.action, "songs_merged"));
const refused = (error: string) => ({ state: expect.objectContaining({ error, done: null, attempt: 1 }) });

describe("mergeSongsAction", () => {
  it("renvoie un visiteur à la connexion, sans rien écrire", async () => {
    session.user = null;
    expect((await merge(kept, [other])).redirect).toContain("/connexion?retour=/admin/chansons/fusion");
    expect(await statuses()).toBe(0);
  });

  it.each(["member", "moderator"] as const)("répond introuvable à un %s", async (globalRole) => {
    await signIn((await insertUser({ globalRole })).id);
    expect(await merge(kept, [other])).toEqual({ notFound: true });
    expect(await statuses()).toBe(0);
  });

  it("fusionne et revient à la fiche de l'artiste", async () => {
    expect(await merge(kept, [other])).toEqual({ redirect: `/admin/artistes/${artistId}?statut=songs-merged` });
    expect(await statuses()).toBe(1);
    expect(await journal()).toEqual([expect.objectContaining({ actorId: adminId, targetId: kept })]);
  });

  it("revient à la page de la liste globale d'où l'on vient", async () => {
    expect(await merge(kept, [other], 2)).toEqual({ redirect: "/admin/chansons/doublons?page=2&statut=songs-merged" });
  });

  it("dit pourquoi elle refuse", async () => {
    expect(await merge(kept, [kept])).toEqual(refused("merge.errors.notDuplicates"));
    expect(await merge(kept, "pas une liste")).toEqual(refused("merge.errors.notDuplicates"));
    expect(await merge(kept, [42])).toEqual(refused("merge.errors.notDuplicates"));
    expect(await merge("abc", [other])).toEqual(refused("merge.errors.notFound"));
    await insertRevision({ authorId: adminId, songId: other });
    expect(await merge(kept, [other])).toEqual(refused("merge.errors.pendingProposal"));
    expect(await statuses()).toBe(0);
  });
});
