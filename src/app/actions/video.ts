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
