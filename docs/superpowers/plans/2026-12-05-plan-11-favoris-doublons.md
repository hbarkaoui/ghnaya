# Fusion des doublons et favoris : plan

**Spec :** `docs/superpowers/specs/2026-12-05-favoris-doublons-design.md`. Exécution en direct, test d'abord, sans
sous-agents.

**Contraintes :** Next 16 (lire `node_modules/next/dist/docs/` au besoin) ; textes en `fr` et `ar` ; ne jamais écrire
dans la base de développement `ghanni`.

## Tâches

- [x] **1. Schéma et migration 0013** : `src/lib/db/schema.ts`, `src/types/admin.ts` (`songs_merged`),
  `drizzle/0013_*.sql` (+ reprise des comptes existants). Test : `tests/integration/favorites.test.ts`.
- [x] **2. Favoris, données** : `src/lib/playlist/favorites.ts` (`ensureFavorites(db, userId): Promise<string>`,
  `setFavorite(db, userId, songId, on): Promise<void>`), `Playlist.isFavorites`, tri en tête, `AddTarget.isFavorites`,
  création à l'inscription (`src/lib/auth/auth.ts`), refus de renommer et de supprimer (`src/app/actions/playlist.ts`),
  action `setFavoriteAction(songId, on)` (`src/app/actions/addToPlaylist.ts`).
- [x] **3. Favoris, écrans** : `FavoriteButton` (dans la portée `AddToPlaylistScope`), fiche, recherche, artiste,
  « Mes playlists », accueil, page et éditeur de playlist, lecteur, feuille d'ajout ; `playlistName(playlist, label)`.
- [x] **4. Fusion, données** : `src/lib/admin/duplicates.ts` (`allDuplicates`, `duplicateCount`, `songsToCompare`),
  `src/lib/admin/songMerge.ts` (`mergeSongs(db, actor, keepId, otherIds)`), `merged_into_id` effacé au rétablissement,
  `mergedTargetOf(id)`. Test : `tests/integration/songMerge.test.ts`.
- [x] **5. Fusion, écrans** : pages `doublons` et `fusion`, action `mergeSongsAction`, cartes partagées avec la fiche
  artiste, liens depuis les onglets, redirections de `/chanson/[id]` et de son lecteur, journal.
- [x] **6. Textes et vérifications** : confidentialité `fr`/`ar`, note d'exploitation (migration 0013),
  `tests/e2e/favorites-merge.spec.ts`, puis `typecheck`, `lint`, tests unitaires, d'intégration et Playwright.
