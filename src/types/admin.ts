/**
 * Journal d'administration (spec 2026-12-04 § 4.4, table `admin_events`). Les listes de valeurs sont partagées
 * avec le schéma (`src/lib/db/schema.ts`), pour qu'il n'y en ait qu'une.
 */
export const ADMIN_ACTIONS = [
  "roles_changed",
  "user_suspended",
  "user_unsuspended",
  "user_closed",
  "songs_removed",
  "songs_restored",
  "songs_dialect_changed",
  "songs_merged",
  "artist_renamed",
  "artist_alias_added",
  "artist_alias_removed",
  "artists_merged",
] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];
export const ADMIN_TARGETS = ["user", "song", "artist"] as const;
export type AdminTarget = (typeof ADMIN_TARGETS)[number];
