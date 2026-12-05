// Dashboard d'admin, lot 3 : redirections d'artistes, consultées par l'import et l'approbation (spec 2026-12-04 § 6.1).
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { publishSong } from "@/lib/admin/songs";
import { addRedirect, lockArtistKeys, redirectGoneArtists, redirectTargetOf } from "@/lib/catalog/artistRedirects";
import { upsertArtist } from "@/lib/catalog/artists";
import { getSongById } from "@/lib/catalog/queries";
import { db, type Tx } from "@/lib/db/client";
import { artistRedirects, artists, songs } from "@/lib/db/schema";
import { approveRevision } from "@/lib/moderation/revisionWrite";
import type { ProposalPayload, ProposedArtist } from "@/types/proposal";
import { runPublicDomainImport } from "../../scripts/import/runPublicDomainImport";
import { insertRevision, insertSong, insertUser, PAYLOAD } from "./factories";
import { resetDb } from "./helpers";

beforeEach(resetDb);

const artistRows = () => db.select().from(artists);
const redirectRows = () => db.select().from(artistRedirects);
const artistRow = async (id: string) => (await db.select().from(artists).where(eq(artists.id, id)))[0];
const target = () => upsertArtist(db, { nameAr: "صابر الرباعي", nameLatin: "Saber Al Robaii", aliases: ["Saber"] });

describe("addRedirect", () => {
  it("pose la redirection ; ignore une clé vide, celle d'un artiste existant, ou une clé déjà redirigée", async () => {
    const a = await target();
    const b = await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    await addRedirect(db, "", a.id, null);
    await addRedirect(db, b.identityKey, a.id, null);
    expect(await redirectRows()).toEqual([]);

    await addRedirect(db, "saber rebai", a.id, null);
    await addRedirect(db, "saber rebai", b.id, randomUUID());
    expect(await redirectRows()).toEqual([{ identityKey: "saber rebai", artistId: a.id, oldArtistId: null }]);
  });
});

describe("redirectTargetOf", () => {
  it("donne l'artiste qui a absorbé l'ancien identifiant, nul sinon", async () => {
    const a = await target();
    const gone = randomUUID();
    await addRedirect(db, "saber rebai", a.id, gone);
    expect(await redirectTargetOf(db, gone)).toBe(a.id);
    expect(await redirectTargetOf(db, randomUUID())).toBeNull();
    expect(await redirectTargetOf(db, "pas-un-uuid")).toBeNull();
  });
});

describe("redirectGoneArtists", () => {
  it("garde les artistes présents et nouveaux, redirige les absorbés, rend `id` nul aux autres disparus", async () => {
    const a = await target();
    const absorbed = randomUUID();
    await addRedirect(db, "saber rebai", a.id, absorbed);
    const cite = (id: string | null): ProposedArtist => ({ id, nameAr: null, nameLatin: "Nom" });
    const payload = { ...PAYLOAD, artists: [cite(a.id), cite(null), cite(absorbed), cite(randomUUID())] };
    expect(await redirectGoneArtists(db, payload)).toEqual({
      ...payload,
      artists: [cite(a.id), cite(null), cite(a.id), cite(null)],
    });
  });
});

describe("upsertArtist après redirection", () => {
  it("renvoie l'artiste visé, avec sa clé, sans rien créer ni changer à ses noms", async () => {
    const a = await target();
    await addRedirect(db, "saber rebai", a.id, null);
    const before = await artistRows();

    expect(await upsertArtist(db, { nameLatin: "Saber Rebai", nameAr: "اسم آخر", aliases: ["Autre alias"] })).toEqual(a);
    expect(await artistRows()).toEqual(before);
  });

  it("préfère un artiste qui porte la clé à une redirection", async () => {
    const a = await target();
    const own = await upsertArtist(db, { nameLatin: "Saber Rebai" });
    // `addRedirect` refuse cette ligne : elle est écrite à la main pour fixer l'ordre de recherche.
    await db.insert(artistRedirects).values({ identityKey: own.identityKey, artistId: a.id });
    expect((await upsertArtist(db, { nameLatin: "Saber Rebai" })).id).toBe(own.id);
  });

  it("un import sous l'ancien nom met à jour la chanson de l'artiste visé, sans doublon", async () => {
    const file = (name: string) => ({
      path: "test.yaml",
      content: `
- key: nouba-test
  title_ar: نوبة تجريبية
  artists: [{ name_latin: ${name} }]
  lyricist: تراث
  traditional: true
  dialect: tn
  lyrics: |
    سطر أول من النوبة
    سطر ثاني من النوبة
`,
    });
    const run = (name: string) => runPublicDomainImport({ db, files: [file(name)], currentYear: 2026, dryRun: false });
    expect(await run("Nouveau Nom")).toMatchObject({ inserted: 1 });
    const [a] = await artistRows();
    await addRedirect(db, "ancien nom", a.id, null);

    expect(await run("Ancien Nom")).toMatchObject({ inserted: 0, updated: 1 });
    expect(await artistRows()).toHaveLength(1);
    const rows = await db.select().from(songs);
    expect(rows).toHaveLength(1);
    expect(rows[0].dedupeKey.startsWith("nouveau nom|")).toBe(true);
  });
});

describe("approbation d'une proposition qui cite un artiste disparu", () => {
  const approve = async (payload: ProposalPayload) => {
    const author = await insertUser();
    const reviewer = await insertUser({ globalRole: "moderator" });
    const revisionId = await insertRevision({ authorId: author.id, payload });
    const result = await approveRevision(db, { revisionId, reviewerId: reviewer.id, note: null });
    if (!result.ok) throw new Error(result.error);
    return (await getSongById(result.songId))!;
  };

  it("cite l'artiste qui l'a absorbé, une seule fois même si la proposition citait les deux", async () => {
    const a = await target();
    const gone = randomUUID();
    await addRedirect(db, "saber rebai", a.id, gone);
    const song = await approve({
      ...PAYLOAD,
      artists: [
        { id: gone, nameAr: null, nameLatin: "Saber Rebai" },
        { id: a.id, nameAr: null, nameLatin: "Saber Al Robaii" },
      ],
    });
    expect(song.artists.map((x) => x.id)).toEqual([a.id]);
    const [row] = await db.select().from(songs).where(eq(songs.id, song.id));
    expect(row.dedupeKey.startsWith(`${a.identityKey}|`)).toBe(true);
    expect(await artistRows()).toHaveLength(1);
    expect((await artistRow(a.id)).nameLatin).toBe("Saber Al Robaii");
  });

  it("sans redirection, le recrée par son nom", async () => {
    const gone = randomUUID();
    const song = await approve({ ...PAYLOAD, artists: [{ id: gone, nameAr: null, nameLatin: "Artiste Disparu" }] });
    expect(song.artists).toMatchObject([{ nameLatin: "Artiste Disparu", role: "main" }]);
    expect(song.artists[0].id).not.toBe(gone);
  });
});

/** Une requête de la base de test attend un verrou consultatif. */
async function waitingOnAdvisory(): Promise<boolean> {
  const res = await db.execute<{ n: string }>(sql`
    SELECT count(*) AS n FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock' AND wait_event = 'advisory'`);
  return Number(res.rows[0].n) > 0;
}

/**
 * Lance `run` pendant qu'une autre transaction tient le verrou exclusif, vérifie qu'il attend, puis le laisse finir.
 * `probe` s'exécute dans la transaction qui tient le verrou, pendant l'attente.
 */
async function whileExclusive<T>(run: () => Promise<T>, probe?: (tx: Tx) => Promise<unknown>): Promise<T> {
  let pending: Promise<T> | undefined;
  let done = false;
  await db.transaction(async (tx) => {
    await lockArtistKeys(tx, "exclusive");
    pending = run().finally(() => (done = true));
    await expect.poll(waitingOnAdvisory).toBe(true);
    expect(done).toBe(false);
    await probe?.(tx);
  });
  return pending!;
}

/** Échoue aussitôt si la ligne est déjà verrouillée par une autre transaction. */
const rowIsFree = (table: "songs" | "song_revisions", id: string) => async (tx: Tx) => {
  await tx.execute(sql`SELECT 1 FROM ${sql.identifier(table)} WHERE id = ${id} FOR UPDATE NOWAIT`);
};

describe("verrou des clés d'artistes", () => {
  it("`upsertArtist` attend la fin d'un verrou exclusif, puis voit ce qu'il a écrit", async () => {
    const a = await target();
    let pending: ReturnType<typeof upsertArtist> | undefined;
    await db.transaction(async (tx) => {
      await lockArtistKeys(tx, "exclusive");
      await addRedirect(tx, "saber rebai", a.id, null);
      pending = upsertArtist(db, { nameLatin: "Saber Rebai" });
      await expect.poll(waitingOnAdvisory).toBe(true);
    });
    expect((await pending!).id).toBe(a.id);
    expect(await artistRows()).toHaveLength(1);
  });

  it("deux verrous partagés ne s'attendent pas", async () => {
    await db.transaction(async (tx) => {
      await lockArtistKeys(tx, "shared");
      await upsertArtist(db, { nameLatin: "Hedi Jouini" });
    });
    expect(await artistRows()).toHaveLength(1);
  });

  it("une transaction qui le tient partagé le reprend sans attendre un exclusif déjà en file", async () => {
    let exclusive: Promise<void> | undefined;
    await db.transaction(async (tx) => {
      await lockArtistKeys(tx, "shared");
      exclusive = db.transaction((other) => lockArtistKeys(other, "exclusive"));
      await expect.poll(waitingOnAdvisory).toBe(true);
      // Comme `publishSong`, puis `approveRevision`, puis `upsertArtist` : sans cela, interblocage.
      await upsertArtist(tx, { nameLatin: "Hedi Jouini" });
    });
    await exclusive;
    expect(await artistRows()).toHaveLength(1);
  });

  it("`approveRevision` le prend avant de verrouiller la proposition", async () => {
    const a = await target();
    const reviewer = await insertUser({ globalRole: "moderator" });
    const revisionId = await insertRevision({
      authorId: (await insertUser()).id,
      payload: { ...PAYLOAD, artists: [{ id: a.id, nameAr: null, nameLatin: "Saber Al Robaii" }] },
    });
    const result = await whileExclusive(
      () => approveRevision(db, { revisionId, reviewerId: reviewer.id, note: null }),
      rowIsFree("song_revisions", revisionId),
    );
    expect(result.ok).toBe(true);
  });

  it("`publishSong` le prend avant de verrouiller la chanson", async () => {
    const admin = await insertUser({ globalRole: "admin" });
    const songId = await insertSong("Chanson");
    const [{ readAt }] = (
      await db.execute<{ readAt: string }>(sql`SELECT updated_at::text AS "readAt" FROM songs WHERE id = ${songId}`)
    ).rows;
    const result = await whileExclusive(
      () => publishSong(db, { adminId: admin.id, songId, readAt, payload: PAYLOAD }),
      rowIsFree("songs", songId),
    );
    expect(result).toEqual({ ok: true, songId });
  });
});
