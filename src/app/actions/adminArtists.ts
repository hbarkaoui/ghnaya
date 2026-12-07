"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect, RedirectType } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cleanArtistName, type NamesError, parseArtistNames } from "@/lib/admin/artistNames";
import { getAdminArtist } from "@/lib/admin/artistQueries";
import { addArtistAlias, mergeArtists, removeArtistAlias, renameArtist } from "@/lib/admin/artists";
import type { Actor } from "@/lib/admin/events";
import { requireAdmin } from "@/lib/admin/gate";
import { isRecentSignIn } from "@/lib/admin/recentSignIn";
import { ARTIST_NAME_MAX_LENGTH } from "@/lib/contribution/validate";
import { db } from "@/lib/db/client";
import { sessionStartedAt } from "@/lib/session";
import type { AdminFormState } from "./admin";

/**
 * Actions de `/admin/artistes/[id]` (spec 2026-12-04 § 6.2 et § 6.3). Une action serveur s'appelle directement, avec
 * n'importe quels arguments : chacune revérifie le droit et ses entrées. Seule la fusion exige une connexion récente.
 */
export interface ArtistFormState extends AdminFormState {
  /** L'autre artiste qui porte le nom refusé : l'écran propose de le fusionner. */
  takenBy: string | null;
}

type Refusal = NamesError | "unchanged" | "keyTaken" | "invalid" | "already" | "aliasGone" | "gone" | "same";

/** Le droit, puis l'artiste de la page, avant de lire le formulaire. */
async function openArtist(artistId: string, previous: AdminFormState) {
  const admin = await requireAdmin(`/admin/artistes/${artistId}`);
  const artist = typeof artistId === "string" ? await getAdminArtist(db, artistId) : null;
  if (!artist) notFound();
  const actor: Actor = { via: "dashboard", actorId: admin.id };
  const state: AdminFormState = { error: null, done: null, reauth: false, attempt: (Number(previous?.attempt) || 0) + 1 };
  return { actor, id: artist.id, state };
}

async function message(error: Refusal): Promise<string> {
  const t = await getTranslations("admin.artists.errors");
  return t(error, { max: String(ARTIST_NAME_MAX_LENGTH) });
}

async function refused(state: AdminFormState, error: Refusal, takenBy: string | null = null): Promise<ArtistFormState> {
  return { ...state, takenBy, error: await message(error) };
}

async function succeeded(
  state: AdminFormState,
  done: "renamed" | "aliasAdded" | "aliasRemoved",
  values?: { count: number; n: string },
): Promise<ArtistFormState> {
  revalidatePath("/", "layout");
  const t = await getTranslations("admin.artists.done");
  return { ...state, takenBy: null, done: t(done, values) };
}

export async function renameArtistAction(
  artistId: string,
  previous: ArtistFormState,
  formData: FormData,
): Promise<ArtistFormState> {
  const { actor, id, state } = await openArtist(artistId, previous);
  const parsed = parseArtistNames(formData.get("nameAr"), formData.get("nameLatin"));
  if (!parsed.ok) return refused(state, parsed.error);
  const result = await renameArtist(db, actor, id, parsed.names);
  if (result.ok) {
    const count = result.collisions.length;
    return succeeded(state, "renamed", { count, n: String(count) });
  }
  // Artiste fusionné entre la lecture et l'écriture.
  if (result.error === "notFound") notFound();
  return refused(state, result.error, result.error === "keyTaken" ? result.artistId : null);
}

export async function addAliasAction(
  artistId: string,
  previous: ArtistFormState,
  formData: FormData,
): Promise<ArtistFormState> {
  const { actor, id, state } = await openArtist(artistId, previous);
  const result = await addArtistAlias(db, actor, id, cleanArtistName(formData.get("alias")));
  if (result.ok) return succeeded(state, "aliasAdded");
  if (result.error === "notFound") notFound();
  return refused(state, result.error, result.error === "keyTaken" ? result.artistId : null);
}

export async function removeAliasAction(
  artistId: string,
  previous: ArtistFormState,
  formData: FormData,
): Promise<ArtistFormState> {
  const { actor, id, state } = await openArtist(artistId, previous);
  // Tel qu'enregistré, sans nettoyage : un alias venu de l'import doit pouvoir être retrouvé.
  const alias = formData.get("alias");
  if (typeof alias !== "string" || (await removeArtistAlias(db, actor, id, alias)) === "notFound") {
    return refused(state, "aliasGone");
  }
  return succeeded(state, "aliasRemoved");
}

/** Absorbe `mergedId` dans `keepId` (§ 6.3). Réussie, elle revient à la fiche gardée. */
export async function mergeArtistsAction(
  keepId: string,
  mergedId: string,
  previous: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  // `useActionState` passe aussi le formulaire, sans champ à lire ici.
  void formData;
  const { actor, id, state } = await openArtist(keepId, previous);
  if (!isRecentSignIn(await sessionStartedAt())) return { ...state, reauth: true };
  if (typeof mergedId !== "string") return { ...state, error: await message("gone") };
  const result = await mergeArtists(db, actor, { keepId: id, mergedId });
  if (!result.ok) return { ...state, error: await message(result.error === "same" ? "same" : "gone") };
  revalidatePath("/", "layout");
  redirect(`/admin/artistes/${id}?statut=merged`, RedirectType.replace);
}
