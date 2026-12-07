// Table song_videos (spec lecteur YouTube §4) : états, priorité du choix manuel, effacement à 30 jours.
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { songVideos } from "@/lib/db/schema";
import { runRetention } from "@/lib/retention/retention";
import { forgetVideo, readVideo, saveManual, saveSearch } from "@/lib/video/store";
import { insertSong } from "./factories";
import { resetDb } from "./helpers";

const age = (songId: string, days: number) =>
  db.execute(sql`UPDATE song_videos SET fetched_at = now() - make_interval(days => ${days}) WHERE song_id = ${songId}`);
const rows = (songId: string) => db.select().from(songVideos).where(eq(songVideos.songId, songId));

describe("song_videos", () => {
  beforeEach(resetDb);

  it("va de « jamais cherchée » à « trouvée » ou « rien »", async () => {
    const id = await insertSong("Ya Lil");
    expect(await readVideo(id)).toEqual({ kind: "unknown" });
    await saveSearch(id, "abcdefghijk");
    expect(await readVideo(id)).toEqual({ kind: "found", videoId: "abcdefghijk", manual: false });
    await saveSearch(id, null);
    expect(await readVideo(id)).toEqual({ kind: "none", manual: false });
  });

  it("une recherche ne remplace pas le choix d'un modérateur", async () => {
    const id = await insertSong("Ya Lil");
    await saveManual(id, null);
    await saveSearch(id, "abcdefghijk");
    expect(await readVideo(id)).toEqual({ kind: "none", manual: true });
    await forgetVideo(id);
    expect(await readVideo(id)).toEqual({ kind: "unknown" });
  });

  it("ignore un résultat de recherche de plus de 30 jours, pas un choix manuel", async () => {
    const searched = await insertSong("A");
    const manual = await insertSong("B");
    await saveSearch(searched, "abcdefghijk");
    await saveManual(manual, "lmnopqrstuv");
    await age(searched, 31);
    await age(manual, 400);
    expect(await readVideo(searched)).toEqual({ kind: "unknown" });
    expect(await readVideo(manual)).toEqual({ kind: "found", videoId: "lmnopqrstuv", manual: true });
  });

  it("la tâche de nuit efface les résultats de plus de 29 jours et garde les choix manuels", async () => {
    const old = await insertSong("A");
    const recent = await insertSong("B");
    const manual = await insertSong("C");
    await saveSearch(old, "abcdefghijk");
    await saveSearch(recent, "abcdefghijk");
    await saveManual(manual, "lmnopqrstuv");
    await age(old, 30);
    await age(recent, 28);
    await age(manual, 400);

    const result = await runRetention(db, { send: async () => {} });

    expect(result.expiredVideos).toBe(1);
    expect(await rows(old)).toHaveLength(0);
    expect(await rows(recent)).toHaveLength(1);
    expect(await rows(manual)).toHaveLength(1);
  });
});
