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

export const EMBED_ORIGIN = "https://www.youtube-nocookie.com";

/** `enablejsapi` : le lecteur signale ses erreurs par `postMessage`, sans script de Google. */
export const embedUrl = (videoId: string) => `${EMBED_ORIGIN}/embed/${videoId}?enablejsapi=1`;

/** Message `onError` du lecteur (vidéo retirée, intégration interdite…). */
export function isPlayerError(data: unknown): boolean {
  if (typeof data !== "string") return false;
  try {
    return (JSON.parse(data) as { event?: unknown } | null)?.event === "onError";
  } catch {
    return false;
  }
}

export const youTubeMusicUrl = (query: string) => `https://music.youtube.com/search?q=${encodeURIComponent(query)}`;

export function videoQuery(song: Pick<Song, "titleAr" | "titleLatin" | "artists">): string {
  const artist = song.artists[0];
  return [song.titleAr ?? song.titleLatin, artist?.nameAr ?? artist?.nameLatin].filter(Boolean).join(" ");
}
