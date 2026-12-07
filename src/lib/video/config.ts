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
