import type { ClubRole } from "@/lib/clubs/membership";
import type { ClubRef } from "@/lib/clubs/types";
import type { Playlist } from "@/types/catalog";
import type { CurrentUser, GlobalRole } from "./types";

/**
 * Qui peut faire quoi (spec §4.2 et §4.3) : le seul endroit où l'on en décide. Les pages s'en servent pour
 * afficher ou non une action, et les Server Actions pour la refuser. Fonctions pures, sans accès à la base :
 * l'appelant leur passe l'utilisateur courant (`getCurrentUser`) et l'objet visé, lus juste avant.
 */

export const canModerate = (user: CurrentUser | null): boolean => user?.isModerator ?? false;

/** Créer un club : réservé aux animateurs, rôle attribué par un admin (spec §10). */
export const canCreateClub = (user: CurrentUser | null): boolean => user?.isAnimator ?? false;

/** Rôle de l'utilisateur dans ce club (`club_members.role`), ou `null` s'il n'en est pas membre. */
export const clubRoleOf = (user: CurrentUser | null, slug: string): ClubRole | null =>
  user?.clubs.find((club) => club.slug === slug)?.role ?? null;

/** Renommer, inviter, promouvoir, supprimer, gérer les playlists du club : ses animateurs (spec §4.3). */
export const canManageClub = (user: CurrentUser | null, slug: string): boolean => clubRoleOf(user, slug) === "animator";

/** Clubs où l'utilisateur peut créer une playlist : ceux qu'il anime. */
export const clubsAnimatedBy = (user: CurrentUser | null): ClubRef[] =>
  (user?.clubs ?? []).filter((club) => club.role === "animator").map(({ slug, name }) => ({ slug, name }));

/**
 * Droits sur une playlist (spec §10) :
 *  - un club est privé : seuls ses membres voient ses playlists ;
 *  - une playlist personnelle est privée : seul son propriétaire la voit ;
 *  - les playlists d'un club se modifient par les animateurs de ce club ; ses membres les lisent et les copient.
 */
export type PlaylistAccess = Pick<Playlist, "club" | "ownerId">;

export function canViewPlaylist(user: CurrentUser | null, playlist: PlaylistAccess): boolean {
  if (!user) return false;
  return playlist.club ? user.clubSlugs.includes(playlist.club.slug) : playlist.ownerId === user.id;
}

export function canEditPlaylist(user: CurrentUser | null, playlist: PlaylistAccess): boolean {
  if (!canViewPlaylist(user, playlist)) return false;
  return playlist.club ? canManageClub(user, playlist.club.slug) : true;
}

/** « Copier dans mes playlists » : pour un membre qui lit la playlist de son club sans pouvoir la modifier. */
export function canCopyPlaylist(user: CurrentUser | null, playlist: PlaylistAccess): boolean {
  return playlist.club !== null && canViewPlaylist(user, playlist) && !canEditPlaylist(user, playlist);
}

/** Proposer un ajout ou une correction : un membre à l'adresse vérifiée (spec §8.7). */
export const canContribute = (user: CurrentUser | null): boolean => user?.emailVerified ?? false;

/**
 * Déclencher la génération d'une translittération : un membre, c'est-à-dire un compte à l'adresse vérifiée
 * (spec §4.3, §7). Un visiteur voit les translittérations existantes, sans en déclencher.
 */
export const canGenerateTranslit = (user: CurrentUser | null): boolean => user?.emailVerified ?? false;

/** Déclencher la recherche d'une vidéo : un compte à l'adresse vérifiée, comme pour la translittération. */
export const canSearchVideo = (user: CurrentUser | null): boolean => user?.emailVerified ?? false;

/**
 * Approuver une proposition : un modérateur, sauf la sienne ; un admin approuve aussi les siennes, pour
 * amorcer la plateforme (spec §4.3). Une proposition d'un compte supprimé (`authorId` nul) n'est à personne.
 * Rejeter reste permis à tout modérateur (`canModerate`).
 */
export function canApproveRevision(user: CurrentUser | null, revision: { authorId: string | null }): boolean {
  if (!user?.isModerator) return false;
  return revision.authorId !== user.id || user.globalRole === "admin";
}

/** Administrer (spec 2026-12-04 § 3) : les admins seuls. */
export const canAdminister = (user: CurrentUser | null): boolean => user?.globalRole === "admin";

/** Rôles, suspension, fermeture depuis `/admin` : jamais sur un compte admin, le sien compris (spec § 4.2). */
export const canActOnAccount = (user: CurrentUser | null, target: { globalRole: GlobalRole }): boolean =>
  canAdminister(user) && target.globalRole !== "admin";
