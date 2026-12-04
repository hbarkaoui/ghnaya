"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin/gate";
import { getAdminSong } from "@/lib/admin/songQueries";
import { publishSong } from "@/lib/admin/songs";
import { artistCandidates } from "@/lib/catalog/artistSuggestions";
import { resolveArtists } from "@/lib/contribution/artists";
import { isSameAsSong } from "@/lib/contribution/correction";
import { translateErrors } from "@/lib/contribution/translateErrors";
import { proposalInputFromFormData, validateProposal, type ProposalErrors } from "@/lib/contribution/validate";
import { db } from "@/lib/db/client";
import { pendingRevisionIdOf } from "@/lib/moderation/queries";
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
  redirect(`/admin/chansons/${published.songId}?statut=${song ? "saved" : "created"}`);
}
