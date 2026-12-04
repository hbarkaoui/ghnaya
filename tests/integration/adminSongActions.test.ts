// Dashboard d'admin, lot 2 : les actions « publier », « retirer », « rétablir une chanson » et en lot (spec
// 2026-12-04 § 5.2 à § 5.4 ; le serveur refuse).
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fr from "../../messages/fr.json";
import type { AdminFormState } from "@/app/actions/admin";
import { BULK_MAX } from "@/lib/admin/songBulk";
import { getAdminSong } from "@/lib/admin/songQueries";
import { artistCandidates } from "@/lib/catalog/artistSuggestions";
import { upsertArtist } from "@/lib/catalog/artists";
import { artistSearchColumns } from "@/lib/catalog/searchColumns";
import { toCurrentUser, type CurrentUser } from "@/lib/auth/types";
import { formValuesFromSong, type ContributionFormValues } from "@/lib/contribution/correction";
import { db } from "@/lib/db/client";
import { adminEvents, artists, songArtists, songRevisions, songs, users } from "@/lib/db/schema";
import { readOutbox } from "@/lib/mail/transport";
import { REVISION_LIMIT } from "@/lib/moderation/limits";
import { NOTE_MAX } from "@/lib/moderation/review";
import { seedFixtures } from "../fixtures/seed";
import { insertRevision, insertSong, insertUser } from "./factories";
import { resetDb } from "./helpers";

const session = vi.hoisted(() => ({ user: null as CurrentUser | null }));
/** Les messages demandés, avec leurs valeurs. */
const translated = vi.hoisted(() => [] as [string, Record<string, unknown> | undefined][]);
/** Vrai : la préparation des e-mails aux contributeurs lève, avant tout envoi. */
const notice = vi.hoisted(() => ({ throws: false }));

vi.mock("@/lib/moderation/removalNotice", async (original) => {
  const real = await original<typeof import("@/lib/moderation/removalNotice")>();
  return {
    notifySongRemoved: async (...args: Parameters<typeof real.notifySongRemoved>) => {
      if (notice.throws) throw new Error("base indisponible");
      return real.notifySongRemoved(...args);
    },
  };
});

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
// Les messages sont rendus sous la forme de leur clé ; chacun est aussi formaté avec le vrai texte français,
// pour qu'une clé ou une valeur manquante fasse échouer le test.
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: "contribute.errors") => {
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
      translated.push([key, values]);
      return key;
    };
  },
  getLocale: async () => "fr",
}));

const { bulkSongsAction, removeSongAction, restoreSongAdminAction, saveSongAction } = await import(
  "@/app/actions/adminSongs"
);

const INITIAL = { errors: {}, attempt: 0 };
const NEW: ContributionFormValues = {
  titleAr: "",
  titleLatin: "Lamma Bada",
  artists: ["Artiste Inédit"],
  lyrics: "يا نسيم الليل سلّم\nعلى الحبايب في الدار",
  dialect: "tn",
  translit: "",
};

function form(values: ContributionFormValues): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    if (name !== "artists") data.set(name, value as string);
  }
  for (const artist of values.artists) data.append("artist", artist);
  data.set("rights", "on");
  return data;
}

/** Soit l'état renvoyé au formulaire, soit l'adresse de la redirection, soit « introuvable ». */
async function save(songId: string | null, readAt: string | null, values: ContributionFormValues) {
  try {
    return { state: await saveSongAction(songId, readAt, INITIAL, form(values)) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "NOT_FOUND") return { notFound: true };
    const match = /^REDIRECT (.+)$/.exec(message);
    if (!match) throw error;
    return { redirect: match[1] };
  }
}

const refused = (field: string, code: string) => ({ state: { errors: { [field]: code }, attempt: 1 } });

async function signIn(userId: string): Promise<void> {
  const [row] = await db.select().from(users).where(eq(users.id, userId));
  session.user = toCurrentUser(row, []);
}

let admin: { id: string };
let songId: string;

beforeEach(async () => {
  await resetDb();
  songId = (await seedFixtures(db)).get("s-sidi-mansour")!;
  admin = await insertUser({ name: "Amel", globalRole: "admin" });
  await signIn(admin.id);
});

/** La chanson, et le formulaire de modification tel qu'il s'ouvre. */
async function opened() {
  const song = (await getAdminSong(db, songId))!;
  return { readAt: song.updatedAt, values: formValuesFromSong(song, "fr") };
}

const state = async () => [
  await db.select().from(songRevisions),
  await db.$count(artists),
  await db.$count(songs),
  await getAdminSong(db, songId),
];

async function nothingWritten(attempt: () => Promise<void>) {
  const before = await state();
  await attempt();
  expect(await state()).toEqual(before);
}

describe("saveSongAction : refus", () => {
  it("renvoie un visiteur à la connexion", async () => {
    const { readAt } = await opened();
    session.user = null;
    await nothingWritten(async () => {
      expect(await save(null, null, NEW)).toEqual({ redirect: "/connexion?retour=/admin/chansons/nouvelle" });
      expect(await save(songId, readAt, NEW)).toEqual({ redirect: `/connexion?retour=/admin/chansons/${songId}` });
    });
  });

  it.each(["member", "moderator"] as const)("répond introuvable à un %s", async (globalRole) => {
    const { readAt } = await opened();
    await signIn((await insertUser({ globalRole })).id);
    await nothingWritten(async () => {
      expect(await save(null, null, NEW)).toEqual({ notFound: true });
      expect(await save(songId, readAt, NEW)).toEqual({ notFound: true });
    });
  });

  it("refuse un formulaire invalide", async () => {
    await nothingWritten(async () => {
      expect(await save(null, null, { ...NEW, lyrics: "" })).toEqual(refused("lyrics", "lyricsMissing"));
    });
  });

  it("refuse une modification qui ne change rien", async () => {
    const { readAt, values } = await opened();
    await nothingWritten(async () => {
      expect(await save(songId, readAt, values)).toEqual(refused("form", "unchanged"));
    });
  });

  it("refuse une chanson inconnue, ou désignée par autre chose qu'un identifiant", async () => {
    await nothingWritten(async () => {
      for (const id of ["", "pas-un-uuid", randomUUID(), [songId] as unknown as string]) {
        expect(await save(id, "", NEW)).toEqual(refused("form", "songMissing"));
      }
    });
  });

  it("refuse une chanson retirée", async () => {
    const { readAt } = await opened();
    await db.update(songs).set({ status: "removed" }).where(eq(songs.id, songId));
    await nothingWritten(async () => {
      expect(await save(songId, readAt, NEW)).toEqual(refused("form", "songRemoved"));
    });
  });

  it("refuse tant que l'admin a une proposition en attente sur la chanson", async () => {
    const { readAt } = await opened();
    await insertRevision({ authorId: admin.id, songId });
    await nothingWritten(async () => {
      expect(await save(songId, readAt, NEW)).toEqual(refused("form", "pendingExists"));
    });
  });

  it("refuse une lecture dépassée ou qui n'est pas une chaîne", async () => {
    const { readAt, values } = await opened();
    await nothingWritten(async () => {
      for (const stale of ["2020-01-01 00:00:00+00", null, [readAt] as unknown as string]) {
        expect(await save(songId, stale, { ...values, titleLatin: "Autre" })).toEqual(refused("form", "changedMeanwhile"));
      }
    });
  });
});

describe("saveSongAction : publication", () => {
  it("ajoute une chanson et mène à sa fiche, sans trace au journal", async () => {
    const result = await save(null, null, NEW);
    const [revision] = await db.select().from(songRevisions);
    expect(revision).toMatchObject({ status: "approved", authorId: admin.id, reviewerId: admin.id });
    expect(result).toEqual({ redirect: `/admin/chansons/${revision.publishedSongId}?statut=created` });
    expect(await db.select().from(adminEvents)).toEqual([]);
  });

  it("modifie une chanson et revient à sa fiche", async () => {
    const { readAt, values } = await opened();
    expect(await save(songId, readAt, { ...values, titleLatin: "Sidi Mansour (live)" })).toEqual({
      redirect: `/admin/chansons/${songId}?statut=saved`,
    });
    expect(await getAdminSong(db, songId)).toMatchObject({ titleLatin: "Sidi Mansour (live)" });
  });

  it("n'applique pas la limite de propositions du jour", async () => {
    for (let n = 0; n <= REVISION_LIMIT.limit; n += 1) {
      expect(await save(null, null, { ...NEW, titleLatin: `Chanson ${n}` })).toHaveProperty("redirect");
    }
    expect(await db.select().from(songRevisions)).toHaveLength(REVISION_LIMIT.limit + 1);
  });
});

describe("saveSongAction : artistes homonymes", () => {
  const NAME = "Homonyme";
  let current: string;

  /** La chanson est celle du second « Homonyme » ; le premier le précède parmi les candidats de la base. */
  beforeEach(async () => {
    const other = (await upsertArtist(db, { nameLatin: NAME })).id;
    const names = { nameAr: "سميّ", nameLatin: NAME, aliases: [] };
    [{ id: current }] = await db
      .insert(artists)
      .values({ ...names, ...artistSearchColumns(names), identityKey: "homonyme bis" })
      .returning({ id: artists.id });
    await db.update(songArtists).set({ artistId: current }).where(eq(songArtists.songId, songId));
    expect((await artistCandidates([NAME])).map((a) => a.id)).toEqual([other, current]);
  });

  it("garde l'artiste de la chanson quand seules les paroles changent", async () => {
    const { readAt, values } = await opened();
    expect(await save(songId, readAt, { ...values, lyrics: `${values.lyrics} آه` })).toHaveProperty("redirect");
    expect((await getAdminSong(db, songId))!.artists.map((a) => a.id)).toEqual([current]);
  });

  it("voit qu'un formulaire renvoyé tel quel ne change rien", async () => {
    const { readAt, values } = await opened();
    await nothingWritten(async () => {
      expect(await save(songId, readAt, values)).toEqual(refused("form", "unchanged"));
    });
  });
});

describe("retirer et rétablir", () => {
  const REASON = "Retrait demandé par les ayants droit.";
  const ACTION_INITIAL: AdminFormState = { error: null, done: null, reauth: false, attempt: 0 };
  let dir: string;
  let outbox = 0;
  let contributor: { id: string; email: string };

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "ghnaya-admin-songs-"));
    process.env.MAIL_TRANSPORT = "outbox";
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  /** Une boîte vide : « rien n'est parti » se lit sûrement. */
  const emptyOutbox = () => {
    process.env.OUTBOX_DIR = join(dir, String((outbox += 1)));
  };
  beforeEach(async () => {
    emptyOutbox();
    notice.throws = false;
    contributor = await insertUser({ name: "Leïla" });
    const revisionId = await insertRevision({ authorId: contributor.id, songId });
    await db
      .update(songRevisions)
      .set({ status: "approved", publishedSongId: songId, reviewedAt: new Date() })
      .where(eq(songRevisions.id, revisionId));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  type Action = (songId: string, previous: AdminFormState, formData: FormData) => Promise<AdminFormState>;
  async function run(action: Action, id: string, fields: Record<string, string> = {}) {
    const data = new FormData();
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    try {
      return { state: await action(id, ACTION_INITIAL, data) };
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "NOT_FOUND") return { notFound: true };
      const match = /^REDIRECT (.+)$/.exec(message);
      if (!match) throw error;
      return { redirect: match[1] };
    }
  }
  const remove = (reason = REASON) => run(removeSongAction, songId, { reason });
  const restore = () => run(restoreSongAdminAction, songId);
  const done = (message: string) => ({ state: { error: null, done: message, reauth: false, attempt: 1 } });
  const error = (message: string) => ({ state: { error: message, done: null, reauth: false, attempt: 1 } });
  const songRow = async () => (await db.select().from(songs).where(eq(songs.id, songId)))[0];

  async function untouched(attempt: () => Promise<void>) {
    const before = [await songRow(), await db.select().from(adminEvents)];
    await attempt();
    expect([await songRow(), await db.select().from(adminEvents)]).toEqual(before);
    expect(await readOutbox(contributor.email)).toBeNull();
  }

  describe.each([
    ["removeSongAction", removeSongAction],
    ["restoreSongAdminAction", restoreSongAdminAction],
  ] as const)("%s : refus", (_, action) => {
    it("renvoie un visiteur à la connexion", async () => {
      session.user = null;
      await untouched(async () => {
        expect(await run(action, songId, { reason: REASON })).toEqual({
          redirect: `/connexion?retour=/admin/chansons/${songId}`,
        });
      });
    });

    it.each(["member", "moderator"] as const)("répond introuvable à un %s", async (globalRole) => {
      await signIn((await insertUser({ globalRole })).id);
      await untouched(async () => {
        expect(await run(action, songId, { reason: REASON })).toEqual({ notFound: true });
      });
    });

    it("répond introuvable pour un identifiant mal formé, inconnu ou qui n'est pas une chaîne", async () => {
      await untouched(async () => {
        for (const id of ["pas-un-uuid", randomUUID(), [songId] as unknown as string]) {
          expect(await run(action, id, { reason: REASON })).toEqual({ notFound: true });
        }
      });
    });
  });

  it("refuse un motif absent, vide ou trop long", async () => {
    await untouched(async () => {
      expect(await run(removeSongAction, songId)).toEqual(error("errors.reasonRequired"));
      expect(await remove(" \r\n \n")).toEqual(error("errors.reasonRequired"));
      expect(await remove("x".repeat(NOTE_MAX + 1))).toEqual(error("reasonTooLong"));
    });
  });

  it("retire avec le motif nettoyé et prévient le contributeur une seule fois", async () => {
    expect(await remove(`\n${REASON}  \r\n`)).toEqual(done("done.removed"));
    expect(await songRow()).toMatchObject({ status: "removed", removedReason: REASON });
    expect((await readOutbox(contributor.email))?.text).toContain(REASON);

    emptyOutbox();
    expect(await remove()).toEqual(error("errors.alreadyRemoved"));
    expect(await readOutbox(contributor.email)).toBeNull();
    expect(await db.select().from(adminEvents)).toHaveLength(1);
  });

  it("retire la chanson même quand l'e-mail ne part pas, et le dit", async () => {
    // Un dossier d'envoi impossible à créer : chaque e-mail échoue.
    const file = join(dir, "occupe");
    await writeFile(file, "");
    process.env.OUTBOX_DIR = join(file, "boite");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await remove()).toEqual(done("done.removed done.mailFailed"));
    expect((await songRow()).status).toBe("removed");
    expect(logged).toHaveBeenCalledWith(JSON.stringify({ event: "removal_notice_failed", songId, failed: 1 }));
  });

  it("compte comme un échec une préparation des e-mails qui lève", async () => {
    notice.throws = true;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await remove()).toEqual(done("done.removed done.mailFailed"));
    expect((await songRow()).status).toBe("removed");
    expect(logged).toHaveBeenCalledWith(JSON.stringify({ event: "removal_notice_failed", songId }));
  });

  it("rétablit une chanson retirée, une seule fois", async () => {
    await remove();
    expect(await restore()).toEqual(done("done.restored"));
    expect(await songRow()).toMatchObject({ status: "published", importLocked: true });
    expect(await restore()).toEqual(error("errors.notRemoved"));
    expect(await db.select().from(adminEvents)).toHaveLength(2);
  });

  describe("bulkSongsAction", () => {
    async function bulk(ids: string[], fields: Record<string, string>) {
      const data = new FormData();
      for (const id of ids) data.append("id", id);
      for (const [name, value] of Object.entries(fields)) data.set(name, value);
      translated.length = 0;
      try {
        return { state: await bulkSongsAction(ACTION_INITIAL, data) };
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message === "NOT_FOUND") return { notFound: true };
        const match = /^REDIRECT (.+)$/.exec(message);
        if (!match) throw error;
        return { redirect: match[1] };
      }
    }
    const removal = { bulk: "remove", reason: REASON };
    const counts = () => translated.find(([key]) => key === "songs.done.bulk")?.[1];
    /** `count` chansons de plus, publiées. */
    const more = async (count: number) => {
      const ids: string[] = [];
      for (let n = 0; n < count; n += 1) ids.push(await insertSong(`En lot ${n}`));
      return ids;
    };

    it("renvoie un visiteur à la connexion", async () => {
      session.user = null;
      await untouched(async () => {
        expect(await bulk([songId], removal)).toEqual({ redirect: "/connexion?retour=/admin/chansons" });
      });
    });

    it.each(["member", "moderator"] as const)("répond introuvable à un %s", async (globalRole) => {
      await signIn((await insertUser({ globalRole })).id);
      await untouched(async () => {
        expect(await bulk([songId], removal)).toEqual({ notFound: true });
      });
    });

    it(`refuse ${BULK_MAX + 1} chansons sans rien écrire`, async () => {
      const ids = [songId, ...(await more(BULK_MAX))];
      await untouched(async () => {
        expect(await bulk(ids, removal)).toEqual(error("songs.errors.tooMany"));
      });
      expect(await db.$count(songs, eq(songs.status, "removed"))).toBe(0);
      expect(translated).toContainEqual(["songs.errors.tooMany", { max: "50" }]);
    });

    it("refuse un formulaire incomplet", async () => {
      await untouched(async () => {
        expect(await bulk([], removal)).toEqual(error("songs.errors.nothing"));
        expect(await bulk([songId], {})).toEqual(error("songs.errors.actionRequired"));
        expect(await bulk([songId], { bulk: "dialect" })).toEqual(error("songs.errors.dialectRequired"));
        expect(await bulk([songId], { bulk: "remove", reason: " " })).toEqual(error("songs.errors.reasonRequired"));
        expect(await bulk([songId], { bulk: "remove", reason: "x".repeat(NOTE_MAX + 1) })).toEqual(
          error("errors.reasonTooLong"),
        );
      });
    });

    it("retire en lot, prévient les contributeurs de chaque chanson retirée et compte les ignorées", async () => {
      const [other, already] = await more(2);
      // La boîte locale garde un message par adresse : un second contributeur pour la seconde chanson.
      const second = await insertUser({ name: "Sami" });
      const revisionId = await insertRevision({ authorId: second.id, songId: other });
      await db
        .update(songRevisions)
        .set({ status: "approved", publishedSongId: other, reviewedAt: new Date() })
        .where(eq(songRevisions.id, revisionId));
      await db.update(songs).set({ status: "removed" }).where(eq(songs.id, already));
      expect(await bulk([songId, other, already], removal)).toEqual(done("songs.done.bulk"));
      expect(counts()).toEqual({ count: 2, n: "2", ignored: 1, m: "1" });
      expect(await db.$count(songs, eq(songs.status, "removed"))).toBe(3);
      for (const { email } of [contributor, second]) expect((await readOutbox(email))?.text).toContain(REASON);
      expect(await db.select().from(adminEvents)).toHaveLength(1);
    });

    it("ne prévient personne après un autre changement, ni pour une chanson déjà retirée", async () => {
      await db.update(songs).set({ status: "removed" }).where(eq(songs.id, songId));
      expect(await bulk([songId], removal)).toEqual(done("songs.done.bulk"));
      expect(counts()).toEqual({ count: 0, n: "0", ignored: 1, m: "1" });
      expect(await bulk([songId], { bulk: "restore" })).toEqual(done("songs.done.bulk"));
      expect(counts()).toEqual({ count: 1, n: "1", ignored: 0, m: "0" });
      expect(await bulk([songId], { bulk: "dialect", dialect: "eg" })).toEqual(done("songs.done.bulk"));
      expect(await songRow()).toMatchObject({ status: "published", dialect: "eg" });
      expect(await readOutbox(contributor.email)).toBeNull();
    });

    it("dit qu'un e-mail n'est pas parti, sans annuler le retrait", async () => {
      notice.throws = true;
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect(await bulk([songId], removal)).toEqual(done("songs.done.bulk songs.done.mailFailed"));
      expect((await songRow()).status).toBe("removed");
    });
  });
});
