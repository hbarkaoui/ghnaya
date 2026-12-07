# Écouter une chanson depuis sa fiche — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Depuis la fiche d'une chanson, écouter une vidéo YouTube trouvée à la demande, avec un lien YouTube Music en repli.

**Architecture:** Une table `song_videos` garde au plus une vidéo par chanson. Un module `src/lib/video/` (sur le modèle de `src/lib/translit/`) interroge l'API de YouTube au premier clic d'un membre. La fiche affiche le lecteur `youtube-nocookie.com` après un accord ; la tâche de nuit efface les résultats de recherche avant 30 jours.

**Tech Stack:** Next 16 (App Router, Server Actions), React 19, Drizzle et PostgreSQL, next-intl, Vitest, Playwright. Aucune nouvelle dépendance.

**Spec:** `docs/superpowers/specs/2026-12-07-lecteur-youtube-design.md`

## Global Constraints

- Lire le guide concerné dans `node_modules/next/dist/docs/` avant d'écrire du code Next (`AGENTS.md`).
- Rien n'est chargé depuis Google avant un clic et un accord ; iframe `youtube-nocookie.com` seulement, aucun script de YouTube.
- Lecteur d'au moins 200 px de haut, sans lecture automatique, rien posé par-dessus.
- Une vidéo trouvée par l'API est effacée avant 30 jours ; un choix de modérateur est gardé et jamais écrasé.
- La clé d'API part en en-tête `X-Goog-Api-Key`, jamais dans une adresse ni un journal.
- 10 recherches par compte et par jour ; délai maximal 8 secondes.
- Tout texte d'interface existe dans `messages/fr.json` et `messages/ar.json`. En arabe, ne pas employer « مشغّل » ni « شغّل » (lexique : réservés).
- Travail sur la branche `feat/lecteur-youtube` : `main` est protégée et sa fusion déploie en production.
- Partir de `origin/main` (PR #28 au 07/12/2026), pas d'un `main` local en retard : les migrations vont jusqu'à `0013`.
- Chaque message de commit se termine par la ligne d'attribution en vigueur dans la session.

## Fichiers

| Fichier | Rôle |
|---|---|
| `src/lib/db/schema.ts`, `drizzle/0014_song_videos.sql` | Table |
| `src/lib/video/types.ts` | Types partagés avec le client |
| `src/lib/video/store.ts` | Lecture et écriture de la table |
| `src/lib/video/link.ts` | Fonctions pures : liens et requête |
| `src/lib/video/youtube.ts` | Appels à l'API, et fournisseur factice |
| `src/lib/video/config.ts` | `VIDEO_PROVIDER`, `YOUTUBE_API_KEY` |
| `src/lib/video/service.ts` | Recherche à la demande, saisie d'un lien |
| `src/app/actions/video.ts` | Actions serveur |
| `src/components/song/SongListen.tsx` | Bouton, accord, lecteur, lien |
| `src/components/song/VideoModeration.tsx` | « Gérer la vidéo » |

---

### Task 1: Table, lecture, écriture, effacement

**Files:**
- Modify: `src/lib/db/schema.ts` (après la table `songs`), `src/lib/retention/retention.ts`
- Create: `drizzle/0014_song_videos.sql` (généré), `src/lib/video/types.ts`, `src/lib/video/store.ts`
- Test: `tests/integration/videoStore.test.ts`

**Interfaces:**
- Produces: `VideoState`, `videoKey(state)` ; `readVideo(songId): Promise<VideoState>`, `saveSearch(songId, videoId | null)`, `saveManual(songId, videoId | null)`, `forgetVideo(songId)`.

- [ ] **Step 1: Créer la branche et versionner la spec et le plan**

```bash
git fetch origin && git switch -c feat/lecteur-youtube origin/main
git add docs/superpowers/specs/2026-12-07-lecteur-youtube-design.md docs/superpowers/plans/2026-12-07-lecteur-youtube.md
git commit -m "docs(video): spec et plan du lecteur YouTube"
```

- [ ] **Step 2: Écrire le test qui échoue**

`tests/integration/videoStore.test.ts` :

```ts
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
```

- [ ] **Step 3: Vérifier qu'il échoue**

Run: `pnpm test:integration videoStore`
Expected: FAIL, `@/lib/video/store` introuvable.

- [ ] **Step 4: Ajouter la table**

Dans `src/lib/db/schema.ts`, juste après la définition de `songs` :

```ts
/** Vidéo YouTube d'une chanson (spec lecteur YouTube §4). `video_id` nul : rien trouvé, ou désactivée. */
export const songVideos = pgTable("song_videos", {
  songId: uuid("song_id")
    .primaryKey()
    .references(() => songs.id, { onDelete: "cascade" }),
  videoId: text("video_id"),
  /** Choix d'un modérateur : gardé sans limite, jamais écrasé par une recherche. */
  manual: boolean("manual").notNull().default(false),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});
```

Run: `pnpm db:generate --name song_videos && pnpm db:migrate`
Expected: `drizzle/0014_song_videos.sql` contient un seul `CREATE TABLE "song_videos"` et sa clé étrangère.

- [ ] **Step 5: Écrire les types et le store**

`src/lib/video/types.ts` :

```ts
// Types partagés avec les composants clients : aucun import serveur ici.
export type VideoState =
  | { kind: "unknown" }
  | { kind: "found"; videoId: string; manual: boolean }
  | { kind: "none"; manual: boolean };

export type VideoResult = { ok: true; videoId: string } | { ok: false; reason: "none" | "signin" | "limit" | "failed" };

export type VideoFormStatus = "idle" | "saved" | "disabled" | "restored" | "badLink" | "unusable" | "saveFailed";

/** Change quand un modérateur décide : le composant d'écoute repart alors de zéro. */
export const videoKey = (state: VideoState): string =>
  state.kind !== "unknown" && state.manual ? `manual-${state.kind === "found" ? state.videoId : "off"}` : "auto";
```

`src/lib/video/store.ts` :

```ts
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import type { VideoState } from "./types";

/** Un résultat de recherche de plus de 30 jours ne compte plus, même si la tâche de nuit n'a pas tourné. */
export async function readVideo(songId: string): Promise<VideoState> {
  const res = await db.execute<{ video_id: string | null; manual: boolean }>(sql`
    SELECT video_id, manual FROM song_videos
    WHERE song_id = ${songId} AND (manual OR fetched_at > now() - interval '30 days')`);
  const row = res.rows[0];
  if (!row) return { kind: "unknown" };
  return row.video_id ? { kind: "found", videoId: row.video_id, manual: row.manual } : { kind: "none", manual: row.manual };
}

export async function saveSearch(songId: string, videoId: string | null): Promise<void> {
  await db.execute(sql`
    INSERT INTO song_videos (song_id, video_id) VALUES (${songId}, ${videoId})
    ON CONFLICT (song_id) DO UPDATE SET video_id = excluded.video_id, fetched_at = now()
    WHERE NOT song_videos.manual`);
}

export async function saveManual(songId: string, videoId: string | null): Promise<void> {
  await db.execute(sql`
    INSERT INTO song_videos (song_id, video_id, manual) VALUES (${songId}, ${videoId}, true)
    ON CONFLICT (song_id) DO UPDATE SET video_id = excluded.video_id, manual = true, fetched_at = now()`);
}

export async function forgetVideo(songId: string): Promise<void> {
  await db.execute(sql`DELETE FROM song_videos WHERE song_id = ${songId}`);
}
```

- [ ] **Step 6: Effacer dans la tâche de nuit**

Dans `src/lib/retention/retention.ts` : ajouter `songVideos` à l'import de `@/lib/db/schema`, puis dans `RETENTION_DAYS` :

```ts
  /** Vidéo trouvée par l'API YouTube : 30 jours au plus, la tâche ne passant qu'une fois par jour. */
  songVideo: 29,
```

Dans `RetentionResult` : `expiredVideos: number;`. Dans `runRetention`, tout à la fin, juste avant le `return` (comme le journal d'administration : un échec ici ne doit bloquer ni suppressions ni avertissements) :

```ts
  const expiredVideos = await db
    .delete(songVideos)
    .where(and(eq(songVideos.manual, false), lt(songVideos.fetchedAt, before(now, RETENTION_DAYS.songVideo))))
    .returning({ id: songVideos.songId });
```

Et dans l'objet retourné : `expiredVideos: expiredVideos.length,`.

- [ ] **Step 7: Vérifier et valider**

Run: `pnpm test:integration videoStore retention && pnpm typecheck`
Expected: PASS.

```bash
git add src/lib/db/schema.ts drizzle src/lib/video src/lib/retention tests/integration/videoStore.test.ts
git commit -m "feat(video): table song_videos, effacée avant 30 jours"
```

---

### Task 2: Liens, API YouTube et configuration

**Files:**
- Create: `src/lib/video/link.ts`, `src/lib/video/youtube.ts`, `src/lib/video/config.ts`
- Modify: `src/lib/system/productionEnv.ts`, `.env.example`, `playwright.config.ts`
- Test: `tests/unit/video/link.test.ts`, `tests/unit/video/youtube.test.ts`, `tests/unit/video/config.test.ts`, `tests/unit/system/productionEnv.test.ts`

**Interfaces:**
- Produces: `parseYouTubeLink(input): string | null`, `embedUrl(id)`, `youTubeMusicUrl(query)`, `videoQuery(song)` ; `VideoProvider { search(query, signal): Promise<string | null>; usable(videoId, signal): Promise<boolean> }`, `QuotaExceededError`, `youtubeProvider(key, fetchFn?)`, `fakeVideoProvider`, `FAKE_VIDEO_ID` ; `videoProviderName(env?)`, `videoProvider(env?): VideoProvider | null`, `videoEnabled(env?): boolean`.

- [ ] **Step 1: Écrire les tests qui échouent**

`tests/unit/video/link.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import { embedUrl, parseYouTubeLink, videoQuery, youTubeMusicUrl } from "@/lib/video/link";

describe("parseYouTubeLink", () => {
  it.each([
    "https://www.youtube.com/watch?v=abcdefghijk",
    "https://youtube.com/watch?v=abcdefghijk&t=30",
    "https://m.youtube.com/watch?v=abcdefghijk",
    "https://music.youtube.com/watch?v=abcdefghijk&list=x",
    "  https://youtu.be/abcdefghijk?si=x  ",
  ])("lit %s", (link) => expect(parseYouTubeLink(link)).toBe("abcdefghijk"));

  it.each([
    "",
    "abcdefghijk",
    "https://exemple.com/watch?v=abcdefghijk",
    "https://youtube.com.exemple.com/watch?v=abcdefghijk",
    "javascript:alert(1)",
    "https://www.youtube.com/watch?v=trop-court",
    "https://www.youtube.com/playlist?list=abcdefghijk",
  ])("refuse %s", (link) => expect(parseYouTubeLink(link)).toBeNull());
});

describe("adresses et requête", () => {
  it("construit le lecteur sans cookies et la recherche YouTube Music", () => {
    expect(embedUrl("abcdefghijk")).toBe("https://www.youtube-nocookie.com/embed/abcdefghijk");
    expect(youTubeMusicUrl("a b&c")).toBe("https://music.youtube.com/search?q=a%20b%26c");
  });

  it("cherche le titre arabe, sinon latin, avec le premier artiste", () => {
    const artists = [{ id: "1", nameAr: "فيروز", nameLatin: "Fairuz", role: "main" as const }];
    expect(videoQuery({ titleAr: "يسعد صباحك", titleLatin: "Yesed", artists })).toBe("يسعد صباحك فيروز");
    expect(videoQuery({ titleAr: null, titleLatin: "Yesed", artists: [] })).toBe("Yesed");
  });
});
```

`tests/unit/video/youtube.test.ts` :

```ts
import { describe, expect, it, vi } from "vitest";
import { QuotaExceededError, youtubeProvider } from "@/lib/video/youtube";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const found = json.bind(null, { items: [{ id: { videoId: "enfants0000" } }, { id: { videoId: "bonne000000" } }] });
const status = () =>
  json({
    items: [
      // L'API ne garantit pas l'ordre : on garde celui de la recherche.
      { id: "bonne000000", status: { embeddable: true, madeForKids: false } },
      { id: "enfants0000", status: { embeddable: true, madeForKids: true } },
    ],
  });
const signal = AbortSignal.timeout(1000);

describe("youtubeProvider", () => {
  it("écarte les vidéos pour enfants et envoie la clé en en-tête", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(found()).mockResolvedValueOnce(status());
    await expect(youtubeProvider("CLE", fetchFn).search("x", signal)).resolves.toBe("bonne000000");
    for (const [url, init] of fetchFn.mock.calls) {
      expect(String(url)).not.toContain("CLE");
      expect(init?.headers).toEqual({ "X-Goog-Api-Key": "CLE" });
    }
    expect(String(fetchFn.mock.calls[0][0])).toContain("videoEmbeddable=true");
  });

  it("rend null sans résultat, sans second appel", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(json({ items: [] }));
    await expect(youtubeProvider("CLE", fetchFn).search("x", signal)).resolves.toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("distingue le quota dépassé des autres erreurs", async () => {
    const quota = vi.fn<typeof fetch>().mockResolvedValue(json({ error: { errors: [{ reason: "quotaExceeded" }] } }, 403));
    await expect(youtubeProvider("CLE", quota).search("x", signal)).rejects.toBeInstanceOf(QuotaExceededError);
    const denied = vi.fn<typeof fetch>().mockResolvedValue(json({ error: { errors: [{ reason: "forbidden" }] } }, 403));
    await expect(youtubeProvider("CLE", denied).search("x", signal)).rejects.toThrow("YouTube search : 403 forbidden");
  });

  it("usable : vrai pour une vidéo intégrable, faux si introuvable", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(status()).mockResolvedValueOnce(json({ items: [] }));
    const provider = youtubeProvider("CLE", fetchFn);
    await expect(provider.usable("bonne000000", signal)).resolves.toBe(true);
    await expect(provider.usable("absente0000", signal)).resolves.toBe(false);
  });
});
```

`tests/unit/video/config.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import { videoEnabled, videoProvider, videoProviderName } from "@/lib/video/config";

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;

describe("configuration de la vidéo", () => {
  it("choisit youtube avec une clé, factice en développement, rien en production sans clé", () => {
    expect(videoProviderName(env({ YOUTUBE_API_KEY: "k" }))).toBe("youtube");
    expect(videoProviderName(env({ NODE_ENV: "development" }))).toBe("fake");
    expect(videoProviderName(env({ NODE_ENV: "production" }))).toBe("none");
    expect(videoProvider(env({ NODE_ENV: "production" }))).toBeNull();
  });

  it("nomme la variable invalide, sans casser la fiche", () => {
    expect(() => videoProviderName(env({ VIDEO_PROVIDER: "vimeo" }))).toThrow(/VIDEO_PROVIDER/);
    expect(videoEnabled(env({ VIDEO_PROVIDER: "vimeo" }))).toBe(false);
    expect(videoEnabled(env({ VIDEO_PROVIDER: "fake" }))).toBe(true);
  });
});
```

Dans `tests/unit/system/productionEnv.test.ts` : ajouter `YOUTUBE_API_KEY: "cle-test",` à `valid()`, ajouter `VIDEO_PROVIDER: "fake", YOUTUBE_API_KEY: undefined,` au cas `e2e`, et ce test :

```ts
  it("refuse la vidéo factice en ligne, et youtube sans clé", () => {
    expect(productionEnvProblems(valid({ VIDEO_PROVIDER: "fake" }))).toEqual([expect.stringMatching(/^VIDEO_PROVIDER=fake/)]);
    expect(productionEnvProblems(valid({ VIDEO_PROVIDER: "youtube", YOUTUBE_API_KEY: undefined }))).toEqual([
      expect.stringMatching(/^VIDEO_PROVIDER=youtube/),
    ]);
  });
```

- [ ] **Step 2: Vérifier qu'ils échouent**

Run: `pnpm test video productionEnv`
Expected: FAIL, modules `@/lib/video/*` introuvables.

- [ ] **Step 3: Écrire les trois modules**

`src/lib/video/link.ts` :

```ts
import type { Song } from "@/types/catalog";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** Identifiant d'un lien YouTube collé par un modérateur, ou `null`. */
export function parseYouTubeLink(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  const id =
    host === "youtu.be"
      ? url.pathname.slice(1)
      : host === "youtube.com" && url.pathname === "/watch"
        ? url.searchParams.get("v")
        : null;
  return id && VIDEO_ID.test(id) ? id : null;
}

export const embedUrl = (videoId: string) => `https://www.youtube-nocookie.com/embed/${videoId}`;

export const youTubeMusicUrl = (query: string) => `https://music.youtube.com/search?q=${encodeURIComponent(query)}`;

export function videoQuery(song: Pick<Song, "titleAr" | "titleLatin" | "artists">): string {
  const artist = song.artists[0];
  return [song.titleAr ?? song.titleLatin, artist?.nameAr ?? artist?.nameLatin].filter(Boolean).join(" ");
}
```

`src/lib/video/youtube.ts` :

```ts
const API = "https://www.googleapis.com/youtube/v3";

export class QuotaExceededError extends Error {}

export interface VideoProvider {
  /** Première vidéo utilisable pour cette recherche, ou `null`. */
  search(query: string, signal: AbortSignal): Promise<string | null>;
  /** La vidéo existe, est intégrable et n'est pas « conçue pour les enfants ». */
  usable(videoId: string, signal: AbortSignal): Promise<boolean>;
}

interface SearchBody {
  items: { id: { videoId: string } }[];
}
interface VideosBody {
  items: { id: string; status: { embeddable?: boolean; madeForKids?: boolean } }[];
}

export function youtubeProvider(apiKey: string, fetchFn: typeof fetch = fetch): VideoProvider {
  async function call<T>(path: string, params: Record<string, string>, signal: AbortSignal): Promise<T> {
    const res = await fetchFn(`${API}/${path}?${new URLSearchParams(params)}`, {
      headers: { "X-Goog-Api-Key": apiKey },
      signal,
      cache: "no-store",
    });
    if (res.ok) return (await res.json()) as T;
    const body = (await res.json().catch(() => null)) as { error?: { errors?: { reason?: string }[] } } | null;
    const reason = body?.error?.errors?.[0]?.reason;
    if (res.status === 429 || reason === "quotaExceeded" || reason === "rateLimitExceeded") throw new QuotaExceededError();
    throw new Error(`YouTube ${path} : ${res.status} ${reason ?? ""}`.trim());
  }

  async function usableIds(ids: string[], signal: AbortSignal): Promise<Set<string>> {
    const body = await call<VideosBody>("videos", { part: "status", id: ids.join(",") }, signal);
    return new Set(body.items.filter((v) => v.status.embeddable && v.status.madeForKids === false).map((v) => v.id));
  }

  return {
    async search(query, signal) {
      const body = await call<SearchBody>(
        "search",
        { part: "snippet", type: "video", videoEmbeddable: "true", maxResults: "5", q: query },
        signal,
      );
      const ids = body.items.map((item) => item.id.videoId);
      if (ids.length === 0) return null;
      const usable = await usableIds(ids, signal);
      return ids.find((id) => usable.has(id)) ?? null;
    },
    async usable(videoId, signal) {
      return (await usableIds([videoId], signal)).has(videoId);
    },
  };
}

/** Développement et tests : sans réseau. */
export const FAKE_VIDEO_ID = "fakeVideo01";

export const fakeVideoProvider: VideoProvider = {
  search: async () => FAKE_VIDEO_ID,
  usable: async (videoId) => videoId !== "unusable000",
};
```

`src/lib/video/config.ts` :

```ts
import { fakeVideoProvider, youtubeProvider, type VideoProvider } from "./youtube";

export type VideoProviderName = "youtube" | "fake" | "none";

/** `VIDEO_PROVIDER` ; vide : youtube si la clé est là, sinon factice hors production et rien en production. */
export function videoProviderName(env: NodeJS.ProcessEnv = process.env): VideoProviderName {
  const name = env.VIDEO_PROVIDER?.trim() || (env.YOUTUBE_API_KEY ? "youtube" : env.NODE_ENV === "production" ? "none" : "fake");
  if (name === "youtube" || name === "fake" || name === "none") return name;
  throw new Error(`VIDEO_PROVIDER invalide : « ${name} ». Valeurs possibles : youtube, fake, none.`);
}

export function videoProvider(env: NodeJS.ProcessEnv = process.env): VideoProvider | null {
  const name = videoProviderName(env);
  if (name === "none") return null;
  return name === "fake" ? fakeVideoProvider : youtubeProvider(env.YOUTUBE_API_KEY ?? "");
}

/** Pour la fiche : une configuration invalide masque le lecteur au lieu de casser la page. */
export function videoEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  try {
    return videoProviderName(env) !== "none";
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Vérifier la configuration de production**

Dans `src/lib/system/productionEnv.ts`, importer `import { videoProviderName } from "@/lib/video/config";` puis, avant la boucle `for (const check of …)` :

```ts
  try {
    const video = videoProviderName(env);
    if (video === "fake" && !local) {
      problems.push("VIDEO_PROVIDER=fake est refusé en production hors de localhost : une vidéo factice serait servie.");
    }
    if (video === "youtube" && !filled(env.YOUTUBE_API_KEY)) {
      problems.push("VIDEO_PROVIDER=youtube demande YOUTUBE_API_KEY.");
    }
  } catch (e) {
    problems.push(reason(e));
  }
```

À la fin de `.env.example` :

```bash

# Vidéo sur la fiche chanson. Sans clé : vidéo factice hors production, lien YouTube Music seul en production.
YOUTUBE_API_KEY=
# youtube | fake | none ; vide : youtube si YOUTUBE_API_KEY est là.
VIDEO_PROVIDER=
```

Dans `playwright.config.ts`, après `TRANSLIT_PROVIDER: "fake",` :

```ts
      // Vidéo factice : aucune recherche réelle, même avec une clé dans .env.
      VIDEO_PROVIDER: "fake",
```

- [ ] **Step 5: Vérifier et valider**

Run: `pnpm test && pnpm typecheck`
Expected: PASS.

```bash
git add src/lib/video src/lib/system/productionEnv.ts .env.example playwright.config.ts tests/unit
git commit -m "feat(video): recherche YouTube, lecture des liens et configuration"
```

---

### Task 3: Recherche à la demande et actions serveur

**Files:**
- Create: `src/lib/video/service.ts`, `src/app/actions/video.ts`
- Modify: `src/lib/auth/permissions.ts`
- Test: `tests/integration/videoActions.test.ts`

**Interfaces:**
- Consumes: Task 1 (`readVideo`, `saveSearch`, `saveManual`, `forgetVideo`, `VideoResult`, `VideoFormStatus`), Task 2 (`parseYouTubeLink`, `videoQuery`, `VideoProvider`, `QuotaExceededError`, `videoProvider`).
- Produces: `canSearchVideo(user)` ; `requestVideo(songId): Promise<VideoResult>` ; `manageVideo(songId, previous: { status: VideoFormStatus }, formData): Promise<{ status: VideoFormStatus }>` avec `formData` : `intent` = `save` | `disable` | `auto`, `link`.

- [ ] **Step 1: Écrire le test qui échoue**

`tests/integration/videoActions.test.ts` :

```ts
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
```

- [ ] **Step 2: Vérifier qu'il échoue**

Run: `pnpm test:integration videoActions`
Expected: FAIL, `@/lib/video/service` introuvable.

- [ ] **Step 3: Écrire le droit, le service et les actions**

Dans `src/lib/auth/permissions.ts`, après `canGenerateTranslit` :

```ts
/** Déclencher la recherche d'une vidéo : un compte à l'adresse vérifiée, comme pour la translittération. */
export const canSearchVideo = (user: CurrentUser | null): boolean => user?.emailVerified ?? false;
```

`src/lib/video/service.ts` :

```ts
import { canSearchVideo } from "@/lib/auth/permissions";
import type { CurrentUser } from "@/lib/auth/types";
import { getSongById } from "@/lib/catalog/queries";
import { hitRateLimit } from "@/lib/ratelimit/fixedWindow";
import { parseYouTubeLink, videoQuery } from "./link";
import { readVideo, saveManual, saveSearch } from "./store";
import type { VideoFormStatus, VideoResult, VideoState } from "./types";
import { QuotaExceededError, type VideoProvider } from "./youtube";

export const VIDEO_SEARCHES_PER_USER = 10;
const DAY_SECONDS = 24 * 60 * 60;
const TIMEOUT_MS = 8_000;
const FAILED: VideoResult = { ok: false, reason: "failed" };

const toResult = (state: VideoState): VideoResult =>
  state.kind === "found" ? { ok: true, videoId: state.videoId } : { ok: false, reason: "none" };

// shortcut: deux clics simultanés sur la même chanson coûtent deux recherches ; un verrou si le quota se tend.
export async function requestSongVideo(
  songId: string,
  user: CurrentUser | null,
  loadProvider: () => VideoProvider | null,
): Promise<VideoResult> {
  const song = await getSongById(songId);
  if (!song) return FAILED;
  const known = await readVideo(songId);
  if (known.kind !== "unknown") return toResult(known);
  if (!user || !canSearchVideo(user)) return { ok: false, reason: "signin" };
  const provider = loadProvider();
  if (!provider) return FAILED;

  const { allowed } = await hitRateLimit(`video:user:${user.id}`, VIDEO_SEARCHES_PER_USER, DAY_SECONDS);
  if (!allowed) return { ok: false, reason: "limit" };

  let videoId: string | null;
  try {
    videoId = await provider.search(videoQuery(song), AbortSignal.timeout(TIMEOUT_MS));
  } catch (error) {
    if (error instanceof QuotaExceededError) return { ok: false, reason: "limit" };
    console.error(`[video] chanson ${songId} : échec de la recherche (${error instanceof Error ? error.message : error})`);
    return FAILED;
  }
  await saveSearch(songId, videoId);
  return toResult(await readVideo(songId));
}

export async function setVideoFromLink(
  songId: string,
  link: string,
  provider: VideoProvider | null,
): Promise<VideoFormStatus> {
  const videoId = parseYouTubeLink(link);
  if (!videoId) return "badLink";
  if (!provider) return "saveFailed";
  try {
    if (!(await provider.usable(videoId, AbortSignal.timeout(TIMEOUT_MS)))) return "unusable";
  } catch (error) {
    console.error(`[video] chanson ${songId} : vérification impossible (${error instanceof Error ? error.message : error})`);
    return "saveFailed";
  }
  await saveManual(songId, videoId);
  return "saved";
}
```

`src/app/actions/video.ts` :

```ts
"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { songExists } from "@/lib/catalog/read";
import { isUuid } from "@/lib/db/uuid";
import { requireModerator } from "@/lib/moderation/gate";
import { getCurrentUser } from "@/lib/session";
import { videoProvider } from "@/lib/video/config";
import { requestSongVideo, setVideoFromLink } from "@/lib/video/service";
import { forgetVideo, saveManual } from "@/lib/video/store";
import type { VideoFormStatus, VideoResult } from "@/lib/video/types";

/** La session vient du serveur ; la configuration n'est lue que si une recherche est permise. */
export async function requestVideo(songId: string): Promise<VideoResult> {
  if (typeof songId !== "string" || !isUuid(songId)) return { ok: false, reason: "failed" };
  return requestSongVideo(songId, await getCurrentUser(), () => videoProvider());
}

export async function manageVideo(
  songId: string,
  _previous: { status: VideoFormStatus },
  formData: FormData,
): Promise<{ status: VideoFormStatus }> {
  await requireModerator(`/chanson/${songId}`);
  if (!isUuid(songId) || !(await songExists(songId))) notFound();

  const intent = formData.get("intent");
  let status: VideoFormStatus;
  if (intent === "disable") {
    await saveManual(songId, null);
    status = "disabled";
  } else if (intent === "auto") {
    await forgetVideo(songId);
    status = "restored";
  } else {
    status = await setVideoFromLink(songId, String(formData.get("link") ?? ""), videoProvider());
  }
  revalidatePath(`/chanson/${songId}`);
  return { status };
}
```

- [ ] **Step 4: Vérifier et valider**

Run: `pnpm test:integration video && pnpm typecheck`
Expected: PASS.

```bash
git add src/lib/video/service.ts src/app/actions/video.ts src/lib/auth/permissions.ts tests/integration/videoActions.test.ts
git commit -m "feat(video): recherche à la demande et gestion par la modération"
```

---

### Task 4: La fiche chanson

**Files:**
- Create: `src/components/song/SongListen.tsx`, `src/components/song/VideoModeration.tsx`
- Modify: `src/app/chanson/[id]/page.tsx`, `src/lib/system/contentSecurityPolicy.ts`, `messages/fr.json`, `messages/ar.json`
- Modify (spec): `docs/superpowers/specs/2026-12-07-lecteur-youtube-design.md` (§ 3)
- Test: `tests/unit/system/contentSecurityPolicy.test.ts`, `tests/e2e/video.spec.ts`

**Interfaces:**
- Consumes: Tasks 1 à 3.
- Produces: `<SongListen songId title musicUrl video enabled canSearch />`, `<VideoModeration songId />`.

- [ ] **Step 1: Écrire les tests qui échouent**

Ajouter à `tests/unit/system/contentSecurityPolicy.test.ts` :

```ts
  it("n'ouvre les cadres qu'au lecteur YouTube sans cookies", () => {
    expect(directives(contentSecurityPolicy("abc123", false))["frame-src"]).toBe("https://www.youtube-nocookie.com");
  });
```

`tests/e2e/video.spec.ts` :

```ts
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/signIn";

const GOOGLE = /^https:\/\/([a-z-]+\.)*(youtube|youtube-nocookie|google|googleapis)\.com\//;

async function openSong(page: Page, query: string, name: RegExp) {
  await page.goto(`/recherche?q=${encodeURIComponent(query)}`);
  await page.getByRole("link", { name }).first().click();
  await expect(page.getByTestId("lyrics")).toBeVisible();
}

/** Rien ne sort vers Google : les requêtes sont notées et remplacées. */
async function interceptGoogle(page: Page): Promise<string[]> {
  const seen: string[] = [];
  await page.route(GOOGLE, (route) => {
    seen.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "<p>video</p>" });
  });
  return seen;
}

test("un membre voit la vidéo après son accord, sans requête vers Google avant", async ({ page }) => {
  const google = await interceptGoogle(page);
  await signIn(page, "leila@example.com", "/");
  await openSong(page, "Ana Wel 3azab", /Ana Wel 3azab/);

  await page.getByRole("button", { name: "Écouter", exact: true }).click();
  const accept = page.getByRole("button", { name: "Afficher la vidéo" });
  await expect(accept).toBeVisible();
  expect(google).toEqual([]);

  await accept.click();
  const frame = page.locator('iframe[title^="Vidéo YouTube"]');
  await expect(frame).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/fakeVideo01");
  expect((await frame.boundingBox())!.height).toBeGreaterThanOrEqual(200);

  // Vidéo gardée en base : un visiteur la voit, et l'accord reste dans ce navigateur.
  await page.context().clearCookies();
  await page.reload();
  await page.getByRole("button", { name: "Écouter", exact: true }).click();
  await expect(frame).toBeVisible();

  await page.getByRole("button", { name: "Retirer mon accord" }).click();
  await expect(frame).toHaveCount(0);
  await page.getByRole("button", { name: "Écouter", exact: true }).click();
  await expect(accept).toBeVisible();
});

test("un visiteur n'a que le lien pour une chanson jamais cherchée", async ({ page }) => {
  const google = await interceptGoogle(page);
  await openSong(page, "انت عمري", /انت عمري/);
  await expect(page.getByRole("link", { name: "Ouvrir dans YouTube Music" })).toHaveAttribute(
    "href",
    /^https:\/\/music\.youtube\.com\/search\?q=/,
  );
  await expect(page.getByRole("button", { name: "Écouter", exact: true })).toHaveCount(0);
  expect(google).toEqual([]);
});
```

- [ ] **Step 2: Vérifier qu'ils échouent**

Run: `pnpm test contentSecurityPolicy && pnpm test:e2e video`
Expected: FAIL (pas de `frame-src`, pas de bouton « Écouter »).

- [ ] **Step 3: Ouvrir les cadres et ajouter les textes**

Dans `src/lib/system/contentSecurityPolicy.ts`, après `"img-src 'self' blob: data:",` :

```ts
    // Lecteur de la fiche chanson, chargé seulement après l'accord.
    "frame-src https://www.youtube-nocookie.com",
```

Dans `messages/fr.json`, nouvelle clé de premier niveau après `song` :

```json
  "listen": {
    "button": "Écouter",
    "consent": "La vidéo vient de YouTube. En l'affichant, vous acceptez les <terms>conditions de YouTube</terms>, et Google reçoit des données de votre navigateur. Voir les <google>règles de Google</google> et <privacy>notre politique de confidentialité</privacy>.",
    "accept": "Afficher la vidéo",
    "withdraw": "Retirer mon accord",
    "searching": "Recherche de la vidéo…",
    "none": "Aucune vidéo trouvée pour cette chanson.",
    "limit": "Pas de nouvelle recherche possible aujourd'hui. Réessayez demain.",
    "failed": "La vidéo n'a pas pu être chargée.",
    "retry": "Réessayer",
    "signin": "<link>Connectez-vous</link> pour chercher la vidéo.",
    "frameTitle": "Vidéo YouTube : {title}",
    "musicLink": "Ouvrir dans YouTube Music",
    "manage": "Gérer la vidéo",
    "linkLabel": "Lien YouTube",
    "save": "Enregistrer le lien",
    "disable": "Désactiver la vidéo",
    "auto": "Revenir à la recherche automatique",
    "saved": "Vidéo enregistrée.",
    "disabled": "Vidéo désactivée.",
    "restored": "Recherche automatique rétablie.",
    "badLink": "Ce lien n'est pas celui d'une vidéo YouTube.",
    "unusable": "Vidéo inutilisable : introuvable, non intégrable ou destinée aux enfants.",
    "saveFailed": "La vérification a échoué. Réessayez."
  },
```

Au même endroit de `messages/ar.json` :

```json
  "listen": {
    "button": "استمع",
    "consent": "هذا الفيديو من YouTube. بعرضه تقبلون <terms>شروط YouTube</terms>، وتتلقّى Google بيانات من متصفّحكم. اطّلعوا على <google>سياسة Google</google> و<privacy>سياسة الخصوصية لدينا</privacy>.",
    "accept": "اعرض الفيديو",
    "withdraw": "سحب موافقتي",
    "searching": "جارٍ البحث عن الفيديو…",
    "none": "لم يُعثر على فيديو لهذه الأغنية.",
    "limit": "لا يمكن إجراء بحث جديد اليوم. أعيدوا المحاولة غدًا.",
    "failed": "تعذّر تحميل الفيديو.",
    "retry": "أعد المحاولة",
    "signin": "<link>سجّلوا الدخول</link> للبحث عن الفيديو.",
    "frameTitle": "فيديو YouTube: {title}",
    "musicLink": "افتح في YouTube Music",
    "manage": "إدارة الفيديو",
    "linkLabel": "رابط YouTube",
    "save": "احفظ الرابط",
    "disable": "عطّل الفيديو",
    "auto": "العودة إلى البحث التلقائي",
    "saved": "تمّ حفظ الفيديو.",
    "disabled": "تمّ تعطيل الفيديو.",
    "restored": "تمّت العودة إلى البحث التلقائي.",
    "badLink": "هذا الرابط ليس لفيديو على YouTube.",
    "unusable": "لا يمكن استعمال هذا الفيديو: غير موجود، أو لا يمكن تضمينه، أو مخصّص للأطفال.",
    "saveFailed": "تعذّر التحقّق. أعيدوا المحاولة."
  },
```

- [ ] **Step 4: Écrire les composants**

`src/components/song/SongListen.tsx` :

```tsx
"use client";

import { ExternalLink, Play } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { requestVideo } from "@/app/actions/video";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui/styles";
import { signInHref } from "@/lib/auth/returnPath";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { embedUrl } from "@/lib/video/link";
import type { VideoResult, VideoState } from "@/lib/video/types";

const CONSENT_KEY = "ghnaya:youtube";
const TEXT_LINK = "font-medium text-link underline underline-offset-4";
const QUIET = "inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-ink-2 hover:bg-well hover:text-ink";

const outside = (href: string) =>
  function OutsideLink(chunks: ReactNode) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
        {chunks}
      </a>
    );
  };

/**
 * « Écouter » (spec lecteur YouTube §3) : rien n'est chargé depuis Google avant le clic et l'accord.
 * Le lien YouTube Music reste dans tous les cas.
 */
export function SongListen({
  songId,
  title,
  musicUrl,
  video,
  enabled,
  canSearch,
}: {
  songId: string;
  title: string;
  musicUrl: string;
  video: VideoState;
  /** Faux sans configuration : seul le lien s'affiche. */
  enabled: boolean;
  canSearch: boolean;
}) {
  const t = useTranslations("listen");
  const [consent, setConsent] = useLocalStorage(CONSENT_KEY);
  const [asked, setAsked] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<VideoResult | null>(null);

  const consented = consent === "1";
  const videoId = video.kind === "found" ? video.videoId : result?.ok ? result.videoId : null;
  const playable = enabled && (video.kind === "found" || (video.kind === "unknown" && canSearch));
  const error = result && !result.ok ? result.reason : null;

  async function load() {
    if (video.kind === "found") return;
    setResult(null);
    setPending(true);
    try {
      setResult(await requestVideo(songId));
    } catch {
      setResult({ ok: false, reason: "failed" });
    }
    setPending(false);
  }

  function start() {
    setAsked(true);
    if (consented) void load();
  }

  const idle = !asked || (consented && !videoId && !pending && !result);

  return (
    <div className="mt-4">
      {playable && idle ? (
        <button type="button" onClick={start} className={BUTTON_SECONDARY}>
          <Play aria-hidden="true" className="size-5 rtl:-scale-x-100" />
          {t("button")}
        </button>
      ) : null}

      {playable && asked && !consented ? (
        <div className="flex flex-col items-start gap-3 rounded-lg bg-well p-4">
          <p className="text-sm text-ink">
            {t.rich("consent", {
              terms: outside("https://www.youtube.com/t/terms"),
              google: outside("https://policies.google.com/privacy"),
              privacy: (chunks) => (
                <Link href="/a-propos/confidentialite#conf-youtube" className={TEXT_LINK}>
                  {chunks}
                </Link>
              ),
            })}
          </p>
          <button
            type="button"
            autoFocus
            onClick={() => {
              setConsent("1");
              void load();
            }}
            className={BUTTON_PRIMARY}
          >
            {t("accept")}
          </button>
        </div>
      ) : null}

      <div role="status">
        {pending ? <p className="text-sm text-ink-2">{t("searching")}</p> : null}
        {error ? (
          <p className="text-sm text-ink-2">
            {error === "signin"
              ? t.rich("signin", {
                  link: (chunks) => (
                    <Link href={signInHref(`/chanson/${songId}`)} className={TEXT_LINK}>
                      {chunks}
                    </Link>
                  ),
                })
              : t(error)}
          </p>
        ) : null}
      </div>
      {error === "failed" ? (
        <button type="button" onClick={() => void load()} className={QUIET}>
          {t("retry")}
        </button>
      ) : null}

      {playable && asked && consented && videoId ? (
        <>
          {/* min-h-50 : 200 px, le minimum de YouTube, qu'un 16/9 seul ne tient pas sur un petit écran. */}
          <iframe
            src={embedUrl(videoId)}
            title={t("frameTitle", { title })}
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="aspect-video min-h-50 w-full rounded-lg border-0 bg-well"
          />
          <button
            type="button"
            onClick={() => {
              setConsent(null);
              setAsked(false);
            }}
            className={QUIET}
          >
            {t("withdraw")}
          </button>
        </>
      ) : null}

      <div className="-mx-3">
        <a href={musicUrl} target="_blank" rel="noopener noreferrer" className={QUIET}>
          <ExternalLink aria-hidden="true" className="size-5" />
          {t("musicLink")}
        </a>
      </div>
    </div>
  );
}
```

`src/components/song/VideoModeration.tsx` :

```tsx
"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { manageVideo } from "@/app/actions/video";
import { TextField } from "@/components/form/TextField";
import { BUTTON_SECONDARY } from "@/components/ui/styles";
import type { VideoFormStatus } from "@/lib/video/types";

/** « Gérer la vidéo », affiché aux seuls modérateurs ; l'action revérifie le droit. */
export function VideoModeration({ songId }: { songId: string }) {
  const t = useTranslations("listen");
  const [state, action, pending] = useActionState(manageVideo.bind(null, songId), {
    status: "idle" as VideoFormStatus,
  });

  return (
    <details className="mt-1">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-ink-2">{t("manage")}</summary>
      <form action={action} className="mt-2 flex flex-col gap-3">
        <TextField label={t("linkLabel")} name="link" type="url" inputMode="url" dir="ltr" />
        <div className="flex flex-wrap gap-2">
          {(["save", "disable", "auto"] as const).map((intent) => (
            <button key={intent} type="submit" name="intent" value={intent} disabled={pending} className={BUTTON_SECONDARY}>
              {t(intent)}
            </button>
          ))}
        </div>
        <p role="status" className="text-sm text-ink-2">
          {state.status === "idle" ? "" : t(state.status)}
        </p>
      </form>
    </details>
  );
}
```

- [ ] **Step 5: Brancher la page**

Dans `src/app/chanson/[id]/page.tsx`, ajouter les imports :

```ts
import { SongListen } from "@/components/song/SongListen";
import { VideoModeration } from "@/components/song/VideoModeration";
import { canModerate, canSearchVideo } from "@/lib/auth/permissions";
import { videoEnabled } from "@/lib/video/config";
import { videoQuery, youTubeMusicUrl } from "@/lib/video/link";
import { readVideo } from "@/lib/video/store";
import { videoKey } from "@/lib/video/types";
```

Remplacer la ligne `const [locale, t, user] = …` par :

```ts
  const [locale, t, user, video] = await Promise.all([getLocale(), getTranslations(), getCurrentUser(), readVideo(song.id)]);
  const listenEnabled = videoEnabled();
```

La fiche est en deux colonnes à partir de 1024 px ; la colonne de gauche reste à l'écran. Y placer le lecteur, entre `<SongHero … />` et `<StickySongBar … />` : sur grand écran on écoute en suivant les paroles, sur téléphone il est entre l'en-tête et les paroles.

```tsx
        <SongListen
          key={videoKey(video)}
          songId={song.id}
          title={songDisplayTitle(song, locale)}
          musicUrl={youTubeMusicUrl(videoQuery(song))}
          video={video}
          enabled={listenEnabled}
          canSearch={canSearchVideo(user)}
        />
```

Et dans la colonne de droite, à la fin du bloc `<div className="mt-4 border-t border-line-subtle pt-3">` (Proposer une correction, Signaler) :

```tsx
              {listenEnabled && canModerate(user) ? <VideoModeration songId={song.id} /> : null}
```

- [ ] **Step 6: Compléter la spec**

Dans la spec, § 3, après le paragraphe sur le lecteur de 200 px :

```markdown
Sous le lecteur, « Retirer mon accord » efface l'accord et ferme la vidéo : il doit pouvoir se retirer aussi facilement qu'il se donne.
```

- [ ] **Step 7: Vérifier et valider**

Run: `pnpm test && pnpm typecheck && pnpm lint && pnpm test:e2e video translit wide-screen`
Expected: PASS.

Puis à l'œil, avec la clé locale (`pnpm dev`), sur une fiche à 320 px et en arabe : bouton, encart, lecteur, retrait de l'accord, « Gérer la vidéo » en modérateur. Chaque essai consomme une des 100 recherches du jour. Vérifier aussi à 1280 × 720, vidéo ouverte : si la colonne de gauche dépasse la hauteur de l'écran, déplacer `SongListen` en tête de la colonne de droite.

```bash
git add src messages tests docs/superpowers/specs
git commit -m "feat(video): écouter une chanson depuis sa fiche"
```

---

### Task 5: Pages juridiques, exploitation, mise en ligne

**Files:**
- Modify: `src/app/a-propos/confidentialite/{fr,ar}.tsx`, `src/app/a-propos/conditions/{fr,ar}.tsx`, `docs/exploitation/mise-en-production.md`
- Test: `tests/e2e/legal.spec.ts`

**Interfaces:**
- Consumes: l'ancre `conf-youtube`, liée par l'encart de la Task 4.

- [ ] **Step 1: Faire échouer le test**

Dans `tests/e2e/legal.spec.ts`, les deux entrées de `PAGES` prennent `date: "7 décembre 2026"`.

Run: `pnpm test:e2e legal`
Expected: FAIL sur les deux pages.

- [ ] **Step 2: Confidentialité en français** (`confidentialite/fr.tsx`)

`updated="Version du 7 décembre 2026."`, et ajouter au commentaire d'en-tête « Vidéos YouTube ajoutées le 07/12/2026, non relues par une juriste. ». Remplacer le paragraphe « Enfin, votre navigateur garde… » par :

```tsx
        <p>
          Enfin, votre navigateur garde dans son stockage local vos préférences du lecteur (taille du texte, mode
          sombre, affichage) et, si vous l&rsquo;avez donné, votre accord pour afficher les vidéos YouTube : ils
          ne sont pas envoyés à Ghnaya.
        </p>
```

Ajouter après la section `conf-prestataires` :

```tsx
      <Section id="conf-youtube" title="Les vidéos YouTube">
        <p>
          La fiche d&rsquo;une chanson peut afficher une vidéo avec le lecteur de YouTube, un service de Google.
          Ghnaya utilise pour cela les services d&rsquo;API de YouTube.
        </p>
        <List>
          <li>
            pour trouver la vidéo, le serveur envoie à Google le titre de la chanson et le nom de
            l&rsquo;artiste, sans aucune donnée de votre compte ;
          </li>
          <li>
            rien n&rsquo;est chargé depuis YouTube avant votre accord. Ensuite, votre navigateur contacte
            YouTube, qui reçoit votre adresse IP et des informations sur votre appareil, et peut déposer des
            cookies ou utiliser le stockage du navigateur ;
          </li>
          <li>cet affichage repose sur votre consentement, que vous pouvez retirer sous la vidéo.</li>
        </List>
        <p>
          Google traite ces données pour son propre compte, selon ses{" "}
          <InlineLink href="https://policies.google.com/privacy">règles de confidentialité</InlineLink>.
        </p>
      </Section>
```

Dans `conf-cookies`, remplacer le premier paragraphe par :

```tsx
        <p>
          Ghnaya ne pose que des cookies nécessaires au fonctionnement du site ou à un choix que vous avez fait,
          sans traceur ni mesure d&rsquo;audience : ils ne demandent donc pas votre consentement. Le lecteur
          vidéo de YouTube, chargé seulement après votre accord, peut en déposer d&rsquo;autres (voir « Les
          vidéos YouTube »). Les cookies de Ghnaya sont :
        </p>
```

- [ ] **Step 3: Confidentialité en arabe** (`confidentialite/ar.tsx`)

`updated="نسخة بتاريخ 7 ديسمبر 2026. النسخة الفرنسية هي المرجع."`. Remplacer le paragraphe « أخيرًا، يحفظ متصفّحكم… » par :

```tsx
        <p>
          أخيرًا، يحفظ متصفّحكم في تخزينه المحلي تفضيلات القارئ (حجم الخطّ، والوضع الداكن، وطريقة العرض)، وموافقتكم
          على عرض فيديوهات <Ltr>YouTube</Ltr> إن منحتموها، ولا تُرسَل إلى غناية.
        </p>
```

Après `conf-prestataires` :

```tsx
      <Section id="conf-youtube" title="فيديوهات YouTube">
        <p>
          قد تعرض صفحة الأغنية فيديو بواسطة <Ltr>YouTube</Ltr>، وهي خدمة من <Ltr>Google</Ltr>. وتستعمل غناية لذلك
          خدمات واجهة برمجة <Ltr>YouTube</Ltr>.
        </p>
        <List>
          <li>
            للعثور على الفيديو، يرسل الخادم إلى <Ltr>Google</Ltr> عنوان الأغنية واسم الفنّان، دون أيّ بيانات من
            حسابكم؛
          </li>
          <li>
            لا يُحمَّل شيء من <Ltr>YouTube</Ltr> قبل موافقتكم. بعدها يتّصل متصفّحكم بـ <Ltr>YouTube</Ltr>، فيتلقّى
            عنوان <Ltr>IP</Ltr> ومعلومات عن جهازكم، وقد يضع ملفّات تعريف ارتباط أو يستعمل تخزين المتصفّح؛
          </li>
          <li>يقوم هذا العرض على موافقتكم، ويمكنكم سحبها أسفل الفيديو.</li>
        </List>
        <p>
          تعالج <Ltr>Google</Ltr> هذه البيانات لحسابها الخاصّ، وفق{" "}
          <InlineLink href="https://policies.google.com/privacy">سياسة الخصوصية لديها</InlineLink>.
        </p>
      </Section>
```

Dans `conf-cookies`, remplacer le premier paragraphe par :

```tsx
        <p>
          لا تضع غناية إلا ملفّات تعريف ارتباط ضرورية لعمل الموقع أو لخيار اخترتموه، دون أدوات تتبّع ولا قياس
          للزوّار، ولذلك لا تتطلّب موافقتكم. أمّا فيديو <Ltr>YouTube</Ltr>، الذي لا يُحمَّل إلا بعد موافقتكم، فقد
          يضع ملفّات أخرى (انظروا «فيديوهات <Ltr>YouTube</Ltr>»). وملفّات غناية هي:
        </p>
```

- [ ] **Step 4: Conditions dans les deux langues**

`conditions/fr.tsx` : `updated="Version du 7 décembre 2026."`, puis après la section `cond-usage` :

```tsx
      <Section id="cond-videos" title="Les vidéos">
        <p>
          La fiche d&rsquo;une chanson peut proposer une vidéo hébergée par YouTube. Ghnaya ne l&rsquo;héberge
          pas et ne la copie pas. En l&rsquo;affichant, vous acceptez les{" "}
          <InlineLink href="https://www.youtube.com/t/terms">conditions d&rsquo;utilisation de YouTube</InlineLink>
          . Une vidéo qui ne correspond pas à la chanson, ou qui porte atteinte à des droits, se signale depuis
          la fiche.
        </p>
      </Section>
```

`conditions/ar.tsx` : `updated="نسخة بتاريخ 7 ديسمبر 2026. النسخة الفرنسية هي المرجع."`, puis après `cond-usage` :

```tsx
      <Section id="cond-videos" title="الفيديوهات">
        <p>
          قد تقترح صفحة الأغنية فيديو مستضافًا على <Ltr>YouTube</Ltr>. غناية لا تستضيفه ولا تنسخه. وبعرضه تقبلون{" "}
          <InlineLink href="https://www.youtube.com/t/terms">شروط استخدام YouTube</InlineLink>. ويمكن الإبلاغ من صفحة
          الأغنية عن فيديو لا يطابقها أو يمسّ بحقوق.
        </p>
      </Section>
```

Si `Ltr` n'est pas importé dans ce fichier, l'ajouter à l'import de `@/components/legal/LegalParts`.

- [ ] **Step 5: Guide d'exploitation**

Dans la liste des variables Vercel de `docs/exploitation/mise-en-production.md`, après `ANTHROPIC_API_KEY (ou TRANSLIT_PROVIDER=none)`, ajouter `` `YOUTUBE_API_KEY` (projet Google `ghnaya`, clé limitée à YouTube Data API v3 ; sans elle, la fiche n'a que le lien YouTube Music) `` et, à la section de la tâche de nuit, « et les vidéos trouvées depuis plus de 29 jours ». À la section 2 « Migrations », ajouter : « La vidéo sur la fiche ajoute `drizzle/0014_song_videos.sql` : à appliquer **avant** de fusionner dans `main`. »

- [ ] **Step 6: Vérification complète**

Run: `pnpm test && pnpm test:integration && pnpm typecheck && pnpm lint && pnpm test:e2e`
Expected: PASS partout.

```bash
git add src/app/a-propos docs/exploitation tests/e2e/legal.spec.ts
git commit -m "docs(video): pages juridiques et exploitation"
```

- [ ] **Step 7: Mise en ligne, avec l'utilisateur**

Ouvrir la PR seulement à sa demande. **Avant la fusion**, dans cet ordre :

1. Relecture juridique (français) et relecture de l'arabe ; lecture des [règles de marque de YouTube](https://developers.google.com/youtube/terms/branding-guidelines).
2. Appliquer la migration à la base de production (guide d'exploitation, section 2). **Obligatoire avant la fusion** : sans la table, toutes les fiches chanson tombent en erreur.
3. Ajouter `YOUTUBE_API_KEY` aux variables de production de Vercel.
4. Fusionner, puis vérifier une fiche en production.
