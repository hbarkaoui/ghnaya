// Recherche à la demande et gestion par la modération (spec lecteur YouTube §5, §6).
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toCurrentUser, type CurrentUser } from "@/lib/auth/types";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { requestSongVideo, VIDEO_SEARCHES_PER_USER } from "@/lib/video/service";
import { readVideo } from "@/lib/video/store";
import { FAKE_VIDEO_ID, QuotaExceededError, type VideoProvider } from "@/lib/video/youtube";
import { insertSong, insertUser } from "./factories";
import { resetDb } from "./helpers";

const session = vi.hoisted(() => ({ user: null as CurrentUser | null }));
vi.mock("@/lib/session", () => ({ getCurrentUser: async () => session.user }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("REDIRECT");
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

const { manageVideo } = await import("@/app/actions/video");

async function person(over: Partial<typeof users.$inferInsert> = {}): Promise<CurrentUser> {
  const { id } = await insertUser(over);
  const [row] = await db.select().from(users).where(eq(users.id, id));
  return toCurrentUser(row, []);
}

const provider = (search: VideoProvider["search"] = async () => FAKE_VIDEO_ID) => ({
  search: vi.fn(search),
  usable: vi.fn(async () => true),
});

beforeEach(async () => {
  await resetDb();
  session.user = null;
  vi.stubEnv("VIDEO_PROVIDER", "fake");
});

describe("requestSongVideo", () => {
  it("un membre déclenche la recherche, le résultat sert ensuite à tous", async () => {
    const id = await insertSong("Ya Lil");
    const search = provider();
    await expect(requestSongVideo(id, await person(), () => search)).resolves.toEqual({ ok: true, videoId: FAKE_VIDEO_ID });
    await expect(requestSongVideo(id, null, () => search)).resolves.toEqual({ ok: true, videoId: FAKE_VIDEO_ID });
    expect(search.search).toHaveBeenCalledTimes(1);
  });

  it("un visiteur ne déclenche rien", async () => {
    const id = await insertSong("Ya Lil");
    const search = provider();
    await expect(requestSongVideo(id, null, () => search)).resolves.toEqual({ ok: false, reason: "signin" });
    expect(search.search).not.toHaveBeenCalled();
  });

  it("« rien trouvé » est retenu : pas de seconde recherche", async () => {
    const id = await insertSong("Ya Lil");
    const search = provider(async () => null);
    const user = await person();
    await expect(requestSongVideo(id, user, () => search)).resolves.toEqual({ ok: false, reason: "none" });
    await expect(requestSongVideo(id, user, () => search)).resolves.toEqual({ ok: false, reason: "none" });
    expect(search.search).toHaveBeenCalledTimes(1);
  });

  it("un quota dépassé ou une erreur n'écrit rien", async () => {
    const id = await insertSong("Ya Lil");
    const user = await person();
    const quota = provider(async () => {
      throw new QuotaExceededError();
    });
    await expect(requestSongVideo(id, user, () => quota)).resolves.toEqual({ ok: false, reason: "limit" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = provider(async () => {
      throw new Error("panne");
    });
    await expect(requestSongVideo(id, user, () => broken)).resolves.toEqual({ ok: false, reason: "failed" });
    expect(await readVideo(id)).toEqual({ kind: "unknown" });
  });

  it("plafonne les recherches d'un compte", async () => {
    const user = await person();
    const search = provider();
    for (let i = 0; i < VIDEO_SEARCHES_PER_USER; i += 1) {
      await requestSongVideo(await insertSong(`S${i}`), user, () => search);
    }
    await expect(requestSongVideo(await insertSong("De trop"), user, () => search)).resolves.toEqual({
      ok: false,
      reason: "limit",
    });
    expect(search.search).toHaveBeenCalledTimes(VIDEO_SEARCHES_PER_USER);
  });
});

describe("manageVideo", () => {
  const send = (songId: string, intent: string, link = "") => {
    const data = new FormData();
    data.set("intent", intent);
    data.set("link", link);
    return manageVideo(songId, { status: "idle" }, data);
  };

  it("est refusée à un membre", async () => {
    const id = await insertSong("Ya Lil");
    session.user = await person();
    await expect(send(id, "disable")).rejects.toThrow("NOT_FOUND");
    expect(await readVideo(id)).toEqual({ kind: "unknown" });
  });

  it("un modérateur colle, désactive, puis revient à la recherche", async () => {
    const id = await insertSong("Ya Lil");
    session.user = await person({ globalRole: "moderator" });
    await expect(send(id, "save", "pas un lien")).resolves.toEqual({ status: "badLink" });
    await expect(send(id, "save", "https://youtu.be/unusable000")).resolves.toEqual({ status: "unusable" });
    await expect(send(id, "save", "https://youtu.be/abcdefghijk")).resolves.toEqual({ status: "saved" });
    expect(await readVideo(id)).toEqual({ kind: "found", videoId: "abcdefghijk", manual: true });
    await expect(send(id, "disable")).resolves.toEqual({ status: "disabled" });
    expect(await readVideo(id)).toEqual({ kind: "none", manual: true });
    await expect(send(id, "auto")).resolves.toEqual({ status: "restored" });
    expect(await readVideo(id)).toEqual({ kind: "unknown" });
  });
});
