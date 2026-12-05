// Dashboard d'admin, lot 3 : les Server Actions sur les artistes (spec 2026-12-04 § 4.3 et § 6 ; le serveur refuse).
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import fr from "../../messages/fr.json";
import type { AdminFormState } from "@/app/actions/admin";
import type { ArtistFormState } from "@/app/actions/adminArtists";
import { toCurrentUser, type CurrentUser } from "@/lib/auth/types";
import { type UpsertedArtist, upsertArtist } from "@/lib/catalog/artists";
import { songDedupeKey } from "@/lib/catalog/songs";
import { ARTIST_NAME_MAX_LENGTH } from "@/lib/contribution/validate";
import { db } from "@/lib/db/client";
import { adminEvents, artistRedirects, artists, songArtists, songs, users } from "@/lib/db/schema";
import { importSong, insertUser } from "./factories";
import { resetDb } from "./helpers";

const session = vi.hoisted(() => ({ user: null as CurrentUser | null, startedAt: null as Date | null }));
const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock("@/lib/session", () => ({
  getCurrentUser: async () => session.user,
  sessionStartedAt: async () => session.startedAt,
}));
vi.mock("next/cache", () => ({ revalidatePath, refresh: vi.fn() }));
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
  getTranslations: async (namespace: "admin.artists.errors") => {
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
      return String(real.raw(key as never)).includes("{") ? `${key} ${JSON.stringify(values)}` : key;
    };
  },
  getLocale: async () => "fr",
}));

const { addAliasAction, mergeArtistsAction, removeAliasAction, renameArtistAction } = await import(
  "@/app/actions/adminArtists"
);

const INITIAL: ArtistFormState = { error: null, done: null, reauth: false, attempt: 0, takenBy: null };

function form(fields: Record<string, string | Blob>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

async function outcome<S>(call: Promise<S>) {
  try {
    return { state: await call };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "NOT_FOUND") return { notFound: true };
    const match = /^REDIRECT (.+)$/.exec(message);
    if (!match) throw error;
    return { redirect: match[1] };
  }
}

type Action = (artistId: string, previous: ArtistFormState, formData: FormData) => Promise<ArtistFormState>;
const run = (action: Action, id: string, fields: Record<string, string | Blob> = {}) =>
  outcome(action(id, INITIAL, form(fields)));
const merge = (keepId: string, mergedId: string) => outcome(mergeArtistsAction(keepId, mergedId, INITIAL, form({})));

const done = (message: string) => ({ state: { error: null, done: message, reauth: false, attempt: 1, takenBy: null } });
const error = (message: string, takenBy: string | null = null) => ({
  state: { error: message, done: null, reauth: false, attempt: 1, takenBy },
});
const mergeState = (change: Partial<AdminFormState>) => ({
  state: { error: null, done: null, reauth: false, attempt: 1, ...change },
});

const artistRow = async (id: string) => (await db.select().from(artists).where(eq(artists.id, id)))[0];
const journal = () => db.select().from(adminEvents);
const snapshot = async () => ({
  artists: await db.select().from(artists).orderBy(artists.id),
  songs: await db.select().from(songs).orderBy(songs.id),
  links: await db.select().from(songArtists).orderBy(songArtists.songId, songArtists.artistId),
  redirects: await db.select().from(artistRedirects).orderBy(artistRedirects.identityKey),
  journal: await journal(),
});
/** Rien n'est écrit, ni l'affichage invalidé, quoi que réponde l'action. */
async function untouched(attempt: () => Promise<void>) {
  const before = await snapshot();
  await attempt();
  expect(await snapshot()).toEqual(before);
  expect(revalidatePath).not.toHaveBeenCalled();
}
const hoursAgo = (n: number) => new Date(Date.now() - n * 3_600_000);

async function signIn(userId: string): Promise<void> {
  const [row] = await db.select().from(users).where(eq(users.id, userId));
  session.user = toCurrentUser(row, []);
  session.startedAt = new Date();
}

let admin: { id: string };
let saber: UpsertedArtist;
let hedi: UpsertedArtist;
let songId: string;

beforeEach(async () => {
  await resetDb();
  revalidatePath.mockClear();
  admin = await insertUser({ globalRole: "admin" });
  await signIn(admin.id);
  saber = await upsertArtist(db, { nameLatin: "Saber Rebai" });
  hedi = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
  songId = await importSong([hedi], "Lamouni");
  await db.update(artists).set({ aliases: ["Hedi J"] }).where(eq(artists.id, saber.id));
});

const ACTIONS: { name: string; call: (id: string) => ReturnType<typeof outcome> }[] = [
  { name: "renameArtistAction", call: (id) => run(renameArtistAction, id, { nameLatin: "Zied Gharsa" }) },
  { name: "addAliasAction", call: (id) => run(addAliasAction, id, { alias: "Sabeur" }) },
  { name: "removeAliasAction", call: (id) => run(removeAliasAction, id, { alias: "Hedi J" }) },
  { name: "mergeArtistsAction", call: (id) => merge(id, hedi.id) },
];

describe.each(ACTIONS)("$name : refus", ({ call }) => {
  it("renvoie un visiteur à la connexion", async () => {
    session.user = null;
    session.startedAt = null;
    await untouched(async () => {
      expect(await call(saber.id)).toEqual({ redirect: `/connexion?retour=/admin/artistes/${saber.id}` });
    });
  });

  it("répond introuvable à un membre et à un modérateur", async () => {
    for (const globalRole of ["member", "moderator"] as const) {
      await signIn((await insertUser({ globalRole })).id);
      await untouched(async () => {
        expect(await call(saber.id)).toEqual({ notFound: true });
      });
    }
  });

  it("répond introuvable pour un artiste mal formé, inconnu ou qui n'est pas une chaîne", async () => {
    for (const id of ["pas-un-uuid", "a\u0000b", randomUUID(), [saber.id] as unknown as string]) {
      await untouched(async () => {
        expect(await call(id)).toEqual({ notFound: true });
      });
    }
  });
});

describe("renameArtistAction", () => {
  it("renomme avec les noms nettoyés, journalise et invalide l'affichage, sans connexion récente", async () => {
    session.startedAt = hoursAgo(48);
    expect(await run(renameArtistAction, saber.id, { nameAr: " صابر  الرباعي ", nameLatin: " Zied  Gharsa " })).toEqual(
      done(`renamed ${JSON.stringify({ count: 0, n: "0" })}`),
    );
    expect(await artistRow(saber.id)).toMatchObject({ nameAr: "صابر الرباعي", nameLatin: "Zied Gharsa" });
    expect(await journal()).toMatchObject([
      { via: "dashboard", actorId: admin.id, action: "artist_renamed", targetType: "artist", targetId: saber.id },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("annonce les doublons probables laissés par une clé déjà prise", async () => {
    // Clé laissée par une collision antérieure : aucun artiste ne la porte plus.
    const mine = await importSong([saber], "Sidi Mansour");
    await db.update(songs).set({ dedupeKey: songDedupeKey("zied gharsa", "Sidi Mansour") }).where(eq(songs.id, songId));
    expect(await run(renameArtistAction, saber.id, { nameLatin: "Zied Gharsa" })).toEqual(
      done(`renamed ${JSON.stringify({ count: 1, n: "1" })}`),
    );
    expect(await journal()).toMatchObject([{ details: { collisions: [mine] } }]);
  });

  it("traduit chaque refus des noms, champs absents ou non textuels compris", async () => {
    const file = new File(["x"], "nom.txt");
    const long = JSON.stringify({ max: String(ARTIST_NAME_MAX_LENGTH) });
    const cases: [Record<string, string | Blob>, string][] = [
      [{}, "missing"],
      [{ nameAr: file, nameLatin: file }, "missing"],
      [{ nameAr: "  ", nameLatin: "\u0000" }, "missing"],
      [{ nameLatin: "a".repeat(ARTIST_NAME_MAX_LENGTH + 1) }, `tooLong ${long}`],
      [{ nameAr: "Saber" }, "arNotArabic"],
      [{ nameLatin: "صابر" }, "latinHasArabic"],
      [{ nameLatin: "?!" }, "unusable"],
      [{ nameLatin: "Saber Rebai" }, "unchanged"],
    ];
    for (const [fields, message] of cases) {
      await untouched(async () => {
        expect(await run(renameArtistAction, saber.id, fields)).toEqual(error(message));
      });
    }
  });

  it("refuse le nom d'un autre artiste et dit lequel", async () => {
    await untouched(async () => {
      expect(await run(renameArtistAction, saber.id, { nameLatin: "Hedi Jouini" })).toEqual(error("keyTaken", hedi.id));
    });
  });

  it("compte les essais, quoi que vaille l'état précédent", async () => {
    const hostile = [null, { attempt: "n'importe quoi" }, { ...INITIAL, attempt: 4, takenBy: hedi.id }];
    const attempts = [];
    for (const previous of hostile) {
      const state = await renameArtistAction(saber.id, previous as ArtistFormState, form({}));
      expect(state.takenBy).toBeNull();
      attempts.push(state.attempt);
    }
    expect(attempts).toEqual([1, 1, 5]);
  });
});

describe("addAliasAction", () => {
  it("ajoute l'alias nettoyé et journalise, sans connexion récente", async () => {
    session.startedAt = hoursAgo(48);
    expect(await run(addAliasAction, saber.id, { alias: "  Sabeur   R " })).toEqual(done("aliasAdded"));
    expect((await artistRow(saber.id)).aliases).toEqual(["Hedi J", "Sabeur R"]);
    expect(await journal()).toMatchObject([
      { actorId: admin.id, action: "artist_alias_added", targetId: saber.id, details: { alias: "Sabeur R" } },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("traduit chaque refus, champ absent ou non textuel compris", async () => {
    const invalid = `invalid ${JSON.stringify({ max: String(ARTIST_NAME_MAX_LENGTH) })}`;
    const cases: [Record<string, string | Blob>, string][] = [
      [{}, invalid],
      [{ alias: new File(["x"], "alias.txt") }, invalid],
      [{ alias: " ?! " }, invalid],
      [{ alias: "a".repeat(ARTIST_NAME_MAX_LENGTH + 1) }, invalid],
      [{ alias: "Saber Rebai" }, "already"],
      [{ alias: " Hedi  J " }, "already"],
    ];
    for (const [fields, message] of cases) {
      await untouched(async () => {
        expect(await run(addAliasAction, saber.id, fields)).toEqual(error(message));
      });
    }
  });

  it("refuse le nom d'un autre artiste et dit lequel", async () => {
    await untouched(async () => {
      expect(await run(addAliasAction, saber.id, { alias: "hedi jouini" })).toEqual(error("keyTaken", hedi.id));
    });
  });
});

describe("removeAliasAction", () => {
  it("retire l'alias et journalise, sans connexion récente", async () => {
    session.startedAt = hoursAgo(48);
    expect(await run(removeAliasAction, saber.id, { alias: "Hedi J" })).toEqual(done("aliasRemoved"));
    expect((await artistRow(saber.id)).aliases).toEqual([]);
    expect(await journal()).toMatchObject([
      { actorId: admin.id, action: "artist_alias_removed", targetId: saber.id, details: { alias: "Hedi J" } },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("dit qu'un alias absent, inconnu ou non textuel n'existe plus", async () => {
    const cases: Record<string, string | Blob>[] = [
      {},
      { alias: new File(["Hedi J"], "alias.txt") },
      { alias: "Saber Rebai" },
      { alias: "hedi j" },
      { alias: "Hedi J\u0000" },
    ];
    for (const fields of cases) {
      await untouched(async () => {
        expect(await run(removeAliasAction, saber.id, fields)).toEqual(error("aliasGone"));
      });
    }
  });
});

describe("mergeArtistsAction", () => {
  it("demande une reconnexion pour une session ouverte il y a plus d'une heure, sans rien écrire", async () => {
    for (const startedAt of [hoursAgo(2), null]) {
      session.startedAt = startedAt;
      await untouched(async () => {
        expect(await merge(saber.id, hedi.id)).toEqual(mergeState({ reauth: true }));
      });
    }
  });

  it("fusionne, journalise, invalide l'affichage et revient à la fiche gardée", async () => {
    expect(await merge(saber.id, hedi.id.toUpperCase())).toEqual({
      redirect: `/admin/artistes/${saber.id}?statut=merged`,
    });
    expect(await artistRow(hedi.id)).toBeUndefined();
    expect(await journal()).toMatchObject([
      {
        via: "dashboard",
        actorId: admin.id,
        action: "artists_merged",
        targetType: "artist",
        targetId: saber.id,
        details: { mergedId: hedi.id, songIds: [songId] },
      },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("dit que l'artiste à absorber n'existe plus : inconnu, mal formé ou non textuel", async () => {
    for (const id of [randomUUID(), "pas-un-uuid", "", undefined, null, 12, [hedi.id], { id: hedi.id }]) {
      await untouched(async () => {
        expect(await merge(saber.id, id as string)).toEqual(mergeState({ error: "gone" }));
      });
    }
  });

  it("refuse qu'un artiste s'absorbe lui-même, même écrit en majuscules", async () => {
    for (const id of [saber.id, saber.id.toUpperCase()]) {
      await untouched(async () => {
        expect(await merge(saber.id, id)).toEqual(mergeState({ error: "same" }));
      });
    }
  });
});
