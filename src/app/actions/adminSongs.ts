"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect, RedirectType } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { duplicatesHref, mergeHref } from "@/lib/admin/duplicateHrefs";
import { duplicateGroupOf } from "@/lib/admin/duplicates";
import type { Actor } from "@/lib/admin/events";
import { requireAdmin } from "@/lib/admin/gate";
import { BULK_MAX, parseBulk } from "@/lib/admin/songBulk";
import { mergeSongs } from "@/lib/admin/songMerge";
import { getAdminSong } from "@/lib/admin/songQueries";
import { bulkSongs, publishSong, removeSong, restoreSongByAdmin } from "@/lib/admin/songs";
import { artistCandidates } from "@/lib/catalog/artistSuggestions";
import { resolveArtists } from "@/lib/contribution/artists";
import { isSameAsSong } from "@/lib/contribution/correction";
import { translateErrors } from "@/lib/contribution/translateErrors";
import { normalizeMultiline, proposalInputFromFormData, validateProposal, type ProposalErrors } from "@/lib/contribution/validate";
import { db } from "@/lib/db/client";
import { pendingRevisionIdOf } from "@/lib/moderation/queries";
import { notifySongRemoved } from "@/lib/moderation/removalNotice";
import { NOTE_MAX } from "@/lib/moderation/review";
import type { AdminFormState } from "./admin";
import type { ContributeState } from "./contribute";

/**
 * Ajoute (`songId` nul) ou modifie une chanson, publiée dès l'envoi (spec 2026-12-04 § 5.2). Mêmes contrôles que
 * `submitProposal`, sans la limite du jour ; `readAt` est l'`updatedAt` de la chanson à l'ouverture du formulaire.
 */
export async function saveSongAction(
  songId: string | null,
  readAt: string | null,
  previous: ContributeState,
  formData: FormData,
): Promise<ContributeState> {
  const admin = await requireAdmin(songId === null ? "/admin/chansons/nouvelle" : `/admin/chansons/${songId}`);
  const fail = async (errors: ProposalErrors): Promise<ContributeState> => ({
    errors: await translateErrors(errors),
    attempt: previous.attempt + 1,
  });

  const song = songId === null ? null : await getAdminSong(db, songId);
  if (songId !== null) {
    if (!song) return fail({ form: { code: "songMissing" } });
    if (song.status === "removed") return fail({ form: { code: "songRemoved" } });
    if (await pendingRevisionIdOf(admin.id, song.id)) return fail({ form: { code: "pendingExists" } });
  }

  const result = validateProposal(proposalInputFromFormData(formData));
  if (!result.ok) return fail(result.errors);

  // Les artistes actuels d'abord : sans relecture derrière, un homonyme de la base ne doit pas les remplacer.
  const known = [...(song?.artists ?? []), ...(await artistCandidates(result.draft.artists))];
  const artists = resolveArtists(result.draft.artists, known);
  const payload = { ...result.draft, artists };
  if (song && isSameAsSong(payload, song)) return fail({ form: { code: "unchanged" } });

  const published = await publishSong(db, {
    adminId: admin.id,
    songId: song?.id ?? null,
    readAt: typeof readAt === "string" ? readAt : null,
    payload,
  });
  if (!published.ok) return fail({ form: { code: published.error } });
  revalidatePath("/", "layout");
  redirect(`/admin/chansons/${published.songId}?statut=${song ? "saved" : "created"}`, RedirectType.replace);
}

/** État de l'essai qui suit `previous`, avant son résultat. Pas de connexion récente exigée pour les chansons. */
const nextState = (previous: AdminFormState): AdminFormState => ({
  error: null,
  done: null,
  reauth: false,
  attempt: (Number(previous?.attempt) || 0) + 1,
});

/** Le droit, puis la chanson, avant de lire le formulaire. */
async function openSong(songId: string, previous: AdminFormState) {
  const admin = await requireAdmin(`/admin/chansons/${songId}`);
  const song = await getAdminSong(db, songId);
  if (!song) notFound();
  const actor: Actor = { via: "dashboard", actorId: admin.id };
  return { actor, songId: song.id, state: nextState(previous) };
}

/** Un envoi raté n'annule pas le retrait : faux, et l'écran le dit. */
async function notifyContributors(songId: string, reason: string): Promise<boolean> {
  try {
    return (await notifySongRemoved(db, { songId, reason })).failed === 0;
  } catch {
    console.error(JSON.stringify({ event: "removal_notice_failed", songId }));
    return false;
  }
}

/** Retire la chanson (spec 2026-12-04 § 5.3) : le motif est envoyé à ses contributeurs. */
export async function removeSongAction(songId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const { actor, songId: id, state } = await openSong(songId, previous);
  const t = await getTranslations("admin.songs");
  const raw = formData.get("reason");
  const reason = typeof raw === "string" ? normalizeMultiline(raw).trim() : "";
  if (!reason) return { ...state, error: t("errors.reasonRequired") };
  if (reason.length > NOTE_MAX) {
    const tAdmin = await getTranslations("admin.errors");
    return { ...state, error: tAdmin("reasonTooLong", { max: String(NOTE_MAX) }) };
  }
  const result = await removeSong(db, actor, id, reason);
  if (result === "notFound") notFound();
  if (result === "notPublished") return { ...state, error: t("errors.alreadyRemoved") };
  revalidatePath("/", "layout");
  const mailed = await notifyContributors(id, reason);
  return { ...state, done: mailed ? t("done.removed") : `${t("done.removed")} ${t("done.mailFailed")}` };
}

// `useActionState` passe aussi le formulaire, sans champ à lire ici.
export async function restoreSongAdminAction(
  songId: string,
  previous: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  void formData;
  const { actor, songId: id, state } = await openSong(songId, previous);
  const t = await getTranslations("admin.songs");
  if ((await restoreSongByAdmin(db, actor, id)) === "notRemoved") return { ...state, error: t("errors.notRemoved") };
  revalidatePath("/", "layout");
  return { ...state, done: t("done.restored") };
}

/**
 * « Garder celle-ci » (spec 2026-12-05 § 1) : fusionne les doublons, puis revient d'où l'on vient : la page `page` de la
 * liste globale, sinon la fiche de l'artiste.
 */
export async function mergeSongsAction(
  keepId: string,
  otherIds: string[],
  page: number | null,
  previous: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  void formData;
  const keep = typeof keepId === "string" ? keepId : "";
  const others = Array.isArray(otherIds) && otherIds.every((id) => typeof id === "string") ? otherIds : [];
  const admin = await requireAdmin(mergeHref([keep, ...others]));
  const state = nextState(previous);
  const t = await getTranslations("admin.songs");
  // L'artiste se lit avant : fusionné, le groupe n'existe plus.
  const group = await duplicateGroupOf(db, [keep, ...others]);
  if (typeof group === "string") return { ...state, error: t(`merge.errors.${group}`) };
  const result = await mergeSongs(db, { via: "dashboard", actorId: admin.id }, keep, others);
  if (result !== "merged") return { ...state, error: t(`merge.errors.${result}`) };
  revalidatePath("/", "layout");
  redirect(
    typeof page === "number" && Number.isSafeInteger(page) && page > 0
      ? duplicatesHref(page, "songs-merged")
      : `/admin/artistes/${group.artistId}?statut=songs-merged`,
    RedirectType.replace,
  );
}

/**
 * Dialecte, retrait ou rétablissement des chansons cochées dans la liste (spec 2026-12-04 § 5.4). Après un retrait,
 * les contributeurs de chaque chanson retirée sont prévenus.
 */
export async function bulkSongsAction(previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin("/admin/chansons");
  const state = nextState(previous);
  const t = await getTranslations("admin");
  const parsed = parseBulk(formData);
  if (!parsed.ok) {
    const error =
      parsed.error === "reasonTooLong"
        ? t("errors.reasonTooLong", { max: String(NOTE_MAX) })
        : t(`songs.errors.${parsed.error}`, { max: String(BULK_MAX) });
    return { ...state, error };
  }
  const { input } = parsed;
  const { changed, ignored } = await bulkSongs(db, { via: "dashboard", actorId: admin.id }, input);
  revalidatePath("/", "layout");
  let mailed = true;
  if (input.action === "remove") {
    // shortcut: envois un par un pendant la requête (50 chansons au plus) ; une file d'attente s'ils la font expirer.
    for (const id of changed) mailed = (await notifyContributors(id, input.reason)) && mailed;
  }
  const done = t("songs.done.bulk", { count: changed.length, n: String(changed.length), ignored, m: String(ignored) });
  return { ...state, done: mailed ? done : `${done} ${t("songs.done.mailFailed")}` };
}
