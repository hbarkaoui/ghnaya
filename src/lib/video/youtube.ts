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
