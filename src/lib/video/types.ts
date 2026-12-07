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
