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
