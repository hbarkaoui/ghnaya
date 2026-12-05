import type { Playlist } from "@/types/catalog";

/** Nom affiché d'une playlist : celle des favoris suit la langue de l'interface (`favorites.name`). */
export const playlistName = (playlist: Pick<Playlist, "name" | "isFavorites">, favoritesName: string): string =>
  playlist.isFavorites ? favoritesName : playlist.name;
