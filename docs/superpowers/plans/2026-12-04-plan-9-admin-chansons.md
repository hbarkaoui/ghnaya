# Dashboard d'administration, lot 2 : les paroles — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un admin liste, ajoute, modifie, retire et rétablit les chansons depuis `/admin/chansons`, une par une ou par lots de 50 au plus.

**Architecture:** On étend le dashboard du lot 1. La liste réutilise les clauses de la recherche publique ; l'ajout et la modification réutilisent le formulaire de proposition et `createRevision` + `approveRevision` dans une seule transaction ; retraits, rétablissements et lots s'écrivent avec leur ligne de journal dans la même transaction. Aucune migration (`admin_events.action` est du texte).

**Tech Stack:** Next.js 16.4.6 (lire `node_modules/next/dist/docs/` avant d'écrire du code Next), React 19, Tailwind 4, next-intl (FR/AR), Drizzle + PostgreSQL, Better Auth, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-dashboard-admin-design.md` (§ 3, § 4.4, § 5, § 7, § 8, § 9).

## Global Constraints

- `/admin` est réservé aux admins : chaque page et chaque Server Action appelle elle-même `requireAdmin(retour)` ; aucune mise en page ne le fait. Une action serveur revérifie toutes ses entrées (elle s'appelle directement avec n'importe quels arguments).
- Pas de connexion récente exigée pour les chansons (spec § 4.3 ne les liste pas).
- L'écriture du journal est dans la même transaction que l'action. Sont journalisés : retrait, rétablissement, lots. L'ajout et la modification sont tracés par leur ligne `song_revisions`, pas par le journal.
- Retrait : motif obligatoire (`NOTE_MAX` de `lib/moderation/review`, nettoyé avec `normalizeMultiline(...).trim()`), `status = removed`, `import_locked = true`, `removed_by_bulk = false`. Rétablissement : le verrou d'import reste posé.
- Lots : 50 identifiants au plus (`BULK_MAX`), refus au-delà côté serveur ; une transaction ; chansons dont le statut ne convient pas ignorées ; résultat « n modifiées, m ignorées ». Un changement de dialecte pose `import_locked`.
- Un e-mail qui ne part pas n'annule pas l'action ; l'écran le dit.
- Mise en page : `PageMain width="wide"`, `PageHeader wide`, tableau à partir de 768 px, cartes en dessous, 50 lignes par page, filtres et page dans l'adresse. `statut` est réservé aux messages de confirmation.
- Tout texte dans `messages/fr.json` ET `messages/ar.json` (mêmes clés ; un admin se dit « مسؤول » en arabe). Mise en page correcte en RTL : classes logiques (`ps-`, `ms-`, `text-start`), cibles tactiles de 44 px.
- Aucune nouvelle dépendance. Aucune migration.
- TDD : chaque test est vu en échec avant le code. Avant chaque commit : `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:integration` passent (base de test : `postgres://ghanni:ghanni@localhost:5433/ghanni_test`).
- Ne jamais toucher au serveur de développement de l'utilisateur (port 3000), ni à la base `ghanni` de développement.
- Commits en français, au format du dépôt (`feat(admin): …`), terminés par la ligne `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

---

### Task 1: Liste des chansons (`/admin/chansons`)

**Files:**
- Create: `src/lib/admin/songFilters.ts` (pur), `src/lib/admin/songQueries.ts` (`server-only`), `src/app/admin/chansons/page.tsx`, `src/components/admin/SongFilters.tsx`, `src/components/admin/SongTable.tsx`
- Modify: `src/lib/search/searchSongs.ts` (exporter les clauses de recherche), `src/components/admin/AdminTabs.tsx`, `messages/fr.json`, `messages/ar.json`
- Test: `tests/unit/adminSongFilters.test.ts` (suivre l'emplacement des tests unitaires existants du lot 1), `tests/integration/adminSongQueries.test.ts`

**Interfaces:**
- Consumes: `first`, `parsePage` de `lib/admin/userFilters` ; `ADMIN_PAGE_SIZE` de `lib/admin/events` ; `prepareQuery`, `MIN_SIGNIFICANT` de `lib/search/query` ; `ARTISTS_OF` de `lib/catalog/queries` ; `DIALECTS`, `SONG_SOURCES` de `types/catalog`.
- Produces (utilisées par les tâches 2 à 4) :

```ts
// lib/admin/songFilters.ts
export interface AdminSongFilters {
  q: string;
  state: "published" | "removed" | null;
  dialect: Dialect | null;
  source: SongSource | null;
  artistId: string | null; // UUID, sinon ignoré
  page: number;
}
export function parseSongFilters(raw: Record<string, string | string[] | undefined>): AdminSongFilters;
export function adminSongsHref(filters: AdminSongFilters): string;
export const NO_SONG_FILTERS: AdminSongFilters; // tout vide, page 1

// lib/admin/songQueries.ts
export interface AdminSongRow {
  id: string; titleAr: string | null; titleLatin: string | null; artists: ArtistRef[];
  dialect: Dialect; source: SongSource; status: "published" | "removed";
}
export function listAdminSongs(db: Db, filters: AdminSongFilters): Promise<{
  items: AdminSongRow[]; total: number; lastPage: number;
  tooShort: boolean;                                   // q non vide de moins de MIN_SIGNIFICANT caractères significatifs
  artist: { id: string; nameAr: string | null; nameLatin: string | null } | null; // l'artiste filtré, s'il existe
}>;
```

Adresse : `?q=&etat=&dialecte=&source=&artiste=&page=`, `etat` vaut `publiee` ou `retiree`. Toute valeur inconnue (ou un `artiste` qui n'est pas un UUID, voir `isUuid`) est ignorée ; l'octet nul est retiré de `q`.

Requête :
- Avec `q` : mêmes clauses que la recherche publique, sans les paroles (`inLyrics: false`) — exporter `buildClauses` de `searchSongs.ts` sous le nom `searchClauses`, sans le dupliquer — dans une transaction qui pose `pg_trgm.word_similarity_threshold` comme `searchSongs` ; tri par score décroissant, puis `COALESCE(title_latin, title_ar)`, puis `id`.
- Sans `q` : tri par `updated_at` décroissant, puis `id`.
- Les chansons retirées sont comprises quand `state` est nul.
- `total` par `count(*) OVER ()` ; une page au-delà de la dernière rend une liste vide.

Écran :
- Titre de page `admin.title`, `robots: { index: false }`, `await requireAdmin(adminSongsHref(filters))`, `AdminTabs` avec un troisième onglet « Chansons » (`/admin/chansons`) après « Journal ».
- `SongFilters` : formulaire GET sur le modèle de `UserFilters` (recherche « Titre ou artiste », sélecteurs Statut, Dialecte, Source, bouton « Filtrer »), `key={adminSongsHref(filters)}` ; l'artiste filtré est gardé dans un champ caché `artiste`.
- Filtre artiste : dans le tableau, chaque nom d'artiste est un lien vers `adminSongsHref({ ...filters, artistId, page: 1 })` ; au-dessus de la liste, « Artiste : <nom> » avec un lien « Retirer le filtre ».
- `SongTable` : même technique que `UserTable` (tableau ≥ 768 px, cartes en dessous, rôles ARIA écrits). Colonnes : Titres (les deux, `lang="ar" dir="rtl"` pour l'arabe, `dir="ltr"` pour le latin ; texte simple à cette tâche, le lien vient à la tâche 2), Artistes, Dialecte (`dialects.*`), Source (`admin.songs.sources.*` : LRCLIB, Domaine public, Contribution), Statut (« Publiée » en texte, « Retirée » en `Badge tone="error"` avec icône).
- Compte « n chansons » (pluriel ICU), `Pagination`, `EmptyState` avec « Effacer les filtres » (`/admin/chansons`) ; recherche trop courte : message « Tapez au moins deux lettres ou chiffres. ».
- Textes sous `admin.tabs.songs` et `admin.songs.*`.

- [ ] **Step 1: Tests unitaires de `songFilters`** (valeurs valides, valeurs inconnues ignorées, octet nul, aller-retour `adminSongsHref(parseSongFilters(...))`, page 1 absente de l'adresse). Les voir échouer, puis écrire le module.
- [ ] **Step 2: Tests d'intégration de `listAdminSongs`** : une chanson retirée est comprise ; chaque filtre (statut, dialecte, source, artiste) ; recherche par titre latin, par titre arabe, par nom d'artiste, en arabizi (les chansons de test doivent avoir leurs colonnes de recherche : les créer avec `createRevision` + `approveRevision`, ou remplir avec `songSearchColumns`) ; une paroles-seule ne remonte pas ; tri par date de mise à jour sans recherche ; 51 chansons donnent 2 pages ; `tooShort`. Voir échouer, puis écrire la requête. `tests/integration/search.test.ts` reste vert.
- [ ] **Step 3: Page, composants, onglet, messages FR et AR.**
- [ ] **Step 4: Mesure sur volume réel** (spec § 8). Script jetable dans le dossier temporaire de session (pas dans le dépôt) : créer la base `ghanni_bench` sur `localhost:5433`, la migrer (`DATABASE_URL=… pnpm db:migrate`), y insérer 48 000 chansons synthétiques (titres arabes et latins variés, colonnes de recherche remplies avec `songSearchColumns`, artistes répartis sur ~3 000 noms), `ANALYZE`, puis chronométrer `listAdminSongs` sur 30 essais par cas : sans filtre, `q` latin, `q` arabe, `etat=retiree`, `artiste`, page 100. Supprimer la base ensuite. Cible : p95 < 300 ms (spec principale § 6.3). Mettre le tableau des p95 dans le rapport ; si un cas dépasse la cible, le signaler (DONE_WITH_CONCERNS) avec le plan `EXPLAIN ANALYZE`, sans ajouter de migration.
- [ ] **Step 5: Commit** `feat(admin): liste des chansons, filtres et recherche`.

---

### Task 2: Ajouter et modifier une chanson

**Files:**
- Create: `src/lib/admin/songs.ts` (`server-only`), `src/app/actions/adminSongs.ts`, `src/lib/contribution/translateErrors.ts` (`server-only`), `src/app/admin/chansons/nouvelle/page.tsx`, `src/app/admin/chansons/[id]/page.tsx`
- Modify: `src/lib/moderation/revisionWrite.ts` (`createRevision` et `approveRevision` acceptent un `Executor`), `src/lib/moderation/queries.ts`, `src/lib/admin/songQueries.ts`, `src/lib/contribution/validate.ts` (codes d'erreur), `src/lib/contribution/routes.ts` (`contributeHref`), `src/app/actions/contribute.ts` (utiliser `translateErrors`), `src/components/contribute/ContributionForm.tsx`, `src/app/admin/chansons/page.tsx`, `src/components/admin/SongTable.tsx`, `messages/fr.json`, `messages/ar.json`
- Test: `tests/integration/adminSongPublish.test.ts`, `tests/integration/adminSongActions.test.ts`, tests unitaires de `contributeHref`

**Interfaces:**
- Consumes: `listAdminSongs`, `adminSongsHref`, `SongTable` (tâche 1) ; `requireAdmin` ; `validateProposal`, `proposalInputFromFormData`, `resolveArtists`, `artistCandidates`, `isSameAsSong`, `formValuesFromSong`.
- Produces :

```ts
// lib/admin/songQueries.ts
export interface AdminSong extends Song {
  status: "published" | "removed";
  removedReason: string | null;
  updatedAt: string; // updated_at::text, comparé tel quel (précision de PostgreSQL)
}
export function getAdminSong(db: Executor, id: string): Promise<AdminSong | null>; // nul : mal formé ou inconnu

// lib/moderation/queries.ts
export function pendingRevisionIdOf(authorId: string, songId: string): Promise<string | null>;

// lib/admin/songs.ts
export type PublishResult =
  | { ok: true; songId: string }
  | { ok: false; error: "songMissing" | "songRemoved" | "changedMeanwhile" | "pendingExists" };
export function publishSong(
  db: Db,
  input: { adminId: string; songId: string | null; readAt: string | null; payload: ProposalPayload },
): Promise<PublishResult>;

// app/actions/adminSongs.ts
export function saveSongAction(songId: string | null, readAt: string | null, previous: ContributeState, formData: FormData): Promise<ContributeState>;

// lib/contribution/translateErrors.ts : la fonction `translate` de contribute.ts, déplacée sans changement
export function translateErrors(errors: ProposalErrors): Promise<ContributeState["errors"]>;

// lib/contribution/routes.ts
export function contributeHref(prefill: ContributePrefill, base?: string): string; // base par défaut "/contribuer"
```

`publishSong`, en **une** transaction :
1. modification : verrouiller la chanson (`SELECT status, updated_at::text … FOR UPDATE`) ; absente → `songMissing` ; retirée → `songRemoved` ; `updated_at::text !== readAt` → `changedMeanwhile` ;
2. `createRevision(tx, …)` ; `pendingExists` le cas échéant ;
3. `approveRevision(tx, { revisionId, reviewerId: adminId, note: null })` ;
4. tout refus ou toute erreur annule la transaction entière (lever une erreur interne et la rattraper hors de la transaction) : aucune ligne `song_revisions`, aucun artiste, aucune chanson ne reste.

`saveSongAction` : `requireAdmin(songId ? "/admin/chansons/<id>" : "/admin/chansons/nouvelle")` ; en modification, lire `getAdminSong` (absente → `songMissing`, retirée → `songRemoved`) puis `pendingRevisionIdOf` (→ `pendingExists`) ; `validateProposal` ; `resolveArtists` ; modification sans changement → `unchanged` ; `publishSong` (pas de `allowRevision` : la limite de 10 par jour ne s'applique pas) ; `revalidatePath("/", "layout")` ; `redirect("/admin/chansons/<id>?statut=saved" | "?statut=created")`. Les refus reviennent en `ContributeState` (`attempt` + 1). Vérifier le type de `readAt` (chaîne) avant usage.

Nouveaux codes `contribute.errors` :
- `songRemoved` : « Cette chanson est retirée : rétablissez-la avant de la modifier. »
- `changedMeanwhile` : « La chanson a changé depuis l'ouverture de ce formulaire : rien n'a été enregistré. Copiez votre saisie si besoin, puis rechargez la page. »

`ContributionForm` : nouvelle prop `admin?: { readAt: string | null }`. Présente : l'action est `saveSongAction.bind(null, songId, admin.readAt)` ; l'adresse suivie à l'ajout est `contributeHref(…, "/admin/chansons/nouvelle")` ; le bouton dit `admin.songs.form.publish` (« Publier la chanson ») à l'ajout, `admin.songs.form.save` (« Enregistrer et publier ») en modification ; le texte sous le bouton est « La chanson est publiée dès l'enregistrement, sans relecture. ». Absente : comportement inchangé.

Écrans :
- Liste : bouton « Ajouter une chanson » vers `/admin/chansons/nouvelle` ; dans `SongTable`, le titre devient un lien vers `/admin/chansons/<id>`.
- `/admin/chansons/nouvelle` : sur le modèle de `src/app/contribuer/page.tsx` (préremplissage `?titre=&artiste=`, encadré `SimilarSongs`), `PageHeader variant="sub"` retour `/admin/chansons`.
- `/admin/chansons/[id]` : `notFound()` si inconnue ; en tête, titres, artistes, statut, source, dialecte, et lien « Voir la chanson » (`/chanson/<id>`) si publiée. Publiée : si l'admin a une proposition en attente, un bloc d'avertissement avec un lien « Voir la proposition » (`/moderation/<revisionId>`) remplace le formulaire (modèle : `src/app/contribuer/[songId]/page.tsx`) ; sinon `<ContributionForm key={song.updatedAt} songId={song.id} initial={formValuesFromSong(song, locale)} admin={{ readAt: song.updatedAt }} />`. Retirée : un bloc « Cette chanson est retirée » avec le motif ; pas de formulaire. Toasts `?statut=saved|created` via `DoneToast`.

- [ ] **Step 1: Tests d'intégration de `publishSong`** : ajout publié (chanson `source = contribution`, colonnes de recherche remplies, ligne `song_revisions` approuvée par l'admin et visible par `revisionsOf(admin)`) ; modification (même id, `import_locked`, translittération vidée quand les paroles changent) ; modification concurrente → `changedMeanwhile` et rien d'écrit (compter `song_revisions` et `artists`) ; chanson retirée ; proposition en attente → `pendingExists` et rien d'écrit ; échec de `approveRevision` en cours de route → aucune ligne `song_revisions`. Voir échouer, puis écrire.
- [ ] **Step 2: Tests de `saveSongAction`** (modèle : `tests/integration/adminActions.test.ts`) : refus d'un non-admin (membre ET modérateur) sans rien écrire ; formulaire invalide ; sans changement ; 11 ajouts le même jour passent ; redirection. Voir échouer, puis écrire.
- [ ] **Step 3: Formulaire et pages, messages FR et AR.** `tests/integration/contributeAction.test.ts` et `approve.test.ts` restent verts.
- [ ] **Step 4: Commit** `feat(admin): ajouter et modifier une chanson, publiée directement`.

---

### Task 3: Retirer et rétablir une chanson

**Files:**
- Create: `src/components/admin/SongRemoval.tsx` (client)
- Modify: `src/lib/admin/songs.ts`, `src/lib/moderation/reportWrite.ts` (`restoreSong` accepte un `Executor`), `src/app/actions/adminSongs.ts`, `src/app/admin/chansons/[id]/page.tsx`, `src/components/admin/JournalEntry.tsx`, `messages/fr.json`, `messages/ar.json`
- Test: `tests/integration/adminSongRemoval.test.ts`, `tests/integration/adminSongActions.test.ts`

**Interfaces:**
- Consumes: `getAdminSong` (tâche 2) ; `logAdminEvent`, `Actor` ; `notifySongRemoved` ; `restoreSong` ; `AdminFormState` de `app/actions/admin` (champ `reauth` toujours faux ici) ; `NOTE_MAX`.
- Produces :

```ts
// lib/admin/songs.ts
export function removeSong(db: Db, actor: Actor, songId: string, reason: string): Promise<"removed" | "notPublished" | "notFound">;
export function restoreSongByAdmin(db: Db, actor: Actor, songId: string): Promise<"restored" | "notRemoved">;
// app/actions/adminSongs.ts
export function removeSongAction(songId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState>;
export function restoreSongAdminAction(songId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState>;
```

- `removeSong` : une transaction ; `UPDATE … WHERE id = … AND status = 'published'` ; journal `songs_removed`, `targetType: "song"`, `targetId: songId`, `details: { reason }`.
- `restoreSongByAdmin` : une transaction ; `restoreSong(tx, id)` ; journal `songs_restored`, mêmes cible, `details: {}`.
- Les signalements ouverts ne sont pas touchés.
- `removeSongAction` : droit, chanson (`notFound()` si inconnue), motif (vide → `admin.errors.reasonRequired` reformulé pour les chansons : `admin.songs.errors.reasonRequired` « Écrivez un motif : il est envoyé aux contributeurs de la chanson. », trop long → `admin.errors.reasonTooLong`), puis `removeSong` ; `notPublished` → « Cette chanson est déjà retirée. » sans e-mail ; après écriture, `notifySongRemoved(db, { songId, reason })` ; `done` « Chanson retirée. », suivi de « Certains e-mails aux contributeurs ne sont pas partis. » si `failed > 0` (une exception de `notifySongRemoved` compte comme un échec et ne fait pas échouer l'action).
- `restoreSongAdminAction` : `notRemoved` → « Cette chanson n'est pas retirée. » ; `done` « Chanson rétablie. ».
- `SongRemoval({ songId, removed, reasonMax })` : un seul composant et un seul état pour les deux sens, comme `SuspensionForm` (le message reste quand le formulaire change ; focus replacé). Publiée : `NoteField` « Motif » (aide « Obligatoire : il est envoyé aux contributeurs de la chanson. ») et bouton `BUTTON_DANGER_OUTLINE` « Retirer la chanson ». Retirée : texte « La chanson sera de nouveau publiée. Elle reste protégée des imports. » et bouton « Rétablir la chanson ».
- La page affiche `SongRemoval` sous le formulaire (publiée, y compris quand une proposition en attente remplace le formulaire) ou sous le bloc « retirée ».
- `JournalEntry` : une cible chanson existante devient un lien vers `/admin/chansons/<id>` (même classe que le lien de compte), titre dans `Bidi`.

- [ ] **Step 1: Tests d'intégration** : retrait (colonnes `status`, `removed_reason`, `import_locked`, `removed_by_bulk = false` ; ligne de journal ; un signalement ouvert reste ouvert) ; second retrait → `notPublished`, une seule ligne de journal ; `runBulk(... restore)` ne rétablit pas cette chanson ; rétablissement (verrou gardé, journal) ; rétablir une publiée → `notRemoved`, rien au journal. Actions : refus d'un non-admin ; motif vide ou trop long ; le contributeur reçoit l'e-mail (`readOutbox`) une seule fois ; envoi en échec : chanson retirée et message. Voir échouer, puis écrire.
- [ ] **Step 2: Composant, page, journal, messages FR et AR.**
- [ ] **Step 3: Commit** `feat(admin): retirer et rétablir une chanson, avec trace au journal`.

---

### Task 4: Actions en lot

**Files:**
- Create: `src/lib/admin/songBulk.ts` (pur : constantes et lecture du formulaire), `src/components/admin/SongBulk.tsx` (client)
- Modify: `src/types/admin.ts` (action `songs_dialect_changed`), `src/lib/admin/songs.ts`, `src/app/actions/adminSongs.ts`, `src/components/admin/SongTable.tsx`, `src/app/admin/chansons/page.tsx`, `src/components/admin/JournalEntry.tsx`, `messages/fr.json`, `messages/ar.json`
- Test: `tests/unit/adminSongBulk.test.ts`, `tests/integration/adminSongBulk.test.ts`, `tests/integration/adminSongActions.test.ts`

**Interfaces:**
- Consumes: `logAdminEvent`, `notifySongRemoved`, `AdminFormState`, `NOTE_MAX`, `isUuid`, `inList` (`lib/db/sqlList`), `DIALECTS`.
- Produces :

```ts
// lib/admin/songBulk.ts
export const BULK_MAX = 50;
export type BulkInput =
  | { action: "dialect"; ids: string[]; dialect: Dialect }
  | { action: "remove"; ids: string[]; reason: string }
  | { action: "restore"; ids: string[] };
export type BulkError = "nothing" | "tooMany" | "actionRequired" | "dialectRequired" | "reasonRequired" | "reasonTooLong";
export function parseBulk(formData: FormData): { ok: true; input: BulkInput } | { ok: false; error: BulkError };
// lib/admin/songs.ts
export function bulkSongs(db: Db, actor: Actor, input: BulkInput): Promise<{ changed: string[]; ignored: number }>;
// app/actions/adminSongs.ts
export function bulkSongsAction(previous: AdminFormState, formData: FormData): Promise<AdminFormState>;
```

- `parseBulk` : champs `id` (répétés, dédoublonnés, seuls les UUID comptent ; aucun → `nothing` ; plus de 50 → `tooMany`), `bulk` (`dialect` | `remove` | `restore`, sinon `actionRequired`), `dialect`, `reason`.
- `bulkSongs` : une transaction. `dialect` : chansons publiées dont le dialecte diffère → `dialect`, `import_locked`, `updated_at`. `remove` : publiées → mêmes colonnes que `removeSong`. `restore` : retirées → publiées, motif effacé, `removed_by_bulk = false`. Les autres (et les identifiants inconnus) sont ignorées. Si au moins une chanson change : **une** ligne de journal (`songs_dialect_changed` | `songs_removed` | `songs_restored`, `targetType: "song"`, `targetId: null`, `details: { count, songIds, dialect? , reason? }`).
- `bulkSongsAction` : `requireAdmin("/admin/chansons")`, `parseBulk`, `bulkSongs` ; après un retrait, `notifySongRemoved` pour chaque chanson retirée, l'une après l'autre ; `done` : « {n} chansons modifiées, {m} ignorées. » (pluriels ICU, `=0` « aucune ignorée ») suivi du message d'e-mails non partis le cas échéant ; `revalidatePath("/", "layout")`.
- `SongTable` : prop `selectable` ; une colonne de cases `name="id"` (nom accessible « Cocher « <titre> » »), 44 px.
- `SongBulk` (client) : un `<form>` qui entoure la liste (le tableau rendu serveur passé en `children`) puis un panneau : case « Tout cocher sur la page », nombre coché, sélecteur « Action » (`name="bulk"` : Changer le dialecte, Retirer, Rétablir), puis le sélecteur de dialecte ou le champ « Motif commun » selon l'action ; « Continuer » (`type="button"`, désactivé sans ligne cochée ou sans action) ouvre la confirmation (« Retirer 3 chansons ? », « Changer le dialecte de 3 chansons ? », « Rétablir 3 chansons ? », boutons « Confirmer » `type="submit"` et « Annuler », focus sur le titre de la confirmation). Un refus garde les cases et la saisie (`onSubmit` + `preventDefault`, comme `ContributionForm`) ; une réussite vide la sélection. Résultat et erreur annoncés (`role="status"` / `role="alert"`).
- La page rend toujours `SongBulk` quand la recherche n'est pas trop courte, avec le tableau **ou** l'état vide en `children` (le message du résultat survit à une liste devenue vide), et `key={adminSongsHref(filters)}` (la sélection ne suit pas un changement de filtre ou de page). Sans ligne, le panneau ne montre que le résultat.
- `JournalEntry` / filtres : libellé `admin.journal.actions.songs_dialect_changed` « Dialecte changé » ; la ligne affiche « Dialecte : <nom> » quand `details.dialect` est un dialecte connu.

- [ ] **Step 1: Tests unitaires de `parseBulk`** (50 acceptés, 51 → `tooMany`, doublons, non-UUID, chaque champ manquant, motif trop long). Voir échouer, puis écrire.
- [ ] **Step 2: Tests d'intégration** : chaque action (effet, chansons ignorées, une ligne de journal avec les identifiants) ; rien à changer → pas de ligne ; 51 identifiants refusés par l'action sans rien écrire ; refus d'un non-admin ; e-mails après un retrait en lot. Voir échouer, puis écrire.
- [ ] **Step 3: Composant, tableau, page, journal, messages FR et AR.**
- [ ] **Step 4: Commit** `feat(admin): actions en lot sur les chansons`.

---

### Task 5: Confidentialité, spécifications et parcours de bout en bout

**Files:**
- Create: `tests/e2e/admin-songs.spec.ts`
- Modify: `src/app/a-propos/confidentialite/fr.tsx`, `src/app/a-propos/confidentialite/ar.tsx`, `docs/superpowers/specs/2026-11-18-plateforme-paroles-design.md` (§ 4.3, § 4.4, § 5, § 9), `docs/superpowers/specs/2026-12-04-dashboard-admin-design.md` (statut, § 5)

**Interfaces:**
- Consumes: tout ce qui précède.

- Confidentialité : les deux passages qui disent « le retrait et le rétablissement en masse de chansons » doivent dire ce qui est journalisé désormais : « le retrait et le rétablissement de chansons, ainsi que le changement de dialecte de plusieurs chansons à la fois ». Même sens en arabe. La date de version (4 décembre 2026) ne change pas ; mettre à jour le commentaire d'en-tête.
- Spec principale : routes `/admin/chansons`, `/admin/chansons/nouvelle`, `/admin/chansons/[id]` (§ 4.4) ; ajout/modification directs, retrait, lots par un admin (§ 4.3, § 9) ; action `songs_dialect_changed` (§ 5), chaque mention datée « 04/12/2026, dashboard d'admin lot 2 » à la manière des mentions du lot 1.
- Spec du dashboard : statut « lots 1 et 2 implémentés » ; au § 5, préciser : le filtre artiste se choisit en cliquant un nom dans la liste ; le journal garde retraits, rétablissements et lots (l'ajout et la modification sont tracés par la proposition) ; un changement de dialecte en lot ne touche que les chansons publiées.
- e2e (1280 × 800, modèle `tests/e2e/admin.spec.ts`, une seule connexion avec un compte qu'aucun autre parcours n'ouvre : `paroles-e2e@example.com`, promu avec `pnpm user:role`) : ajouter une chanson au titre unique (artiste « Hedi Jouini ») ; la voir publiée ; modifier ses paroles ; la retirer avec motif, constater la page publique introuvable ; la rétablir ; depuis la liste filtrée sur son titre, la cocher, changer le dialecte en lot, puis la retirer en lot (elle ne reste pas publiée après le test) ; le journal montre ces gestes. Puis en arabe, à largeur de téléphone : la liste et la fiche sans débordement horizontal.
- Les autres parcours restent verts.

- [ ] **Step 1: Écrire le parcours e2e, le lancer, corriger ce qu'il révèle.**
- [ ] **Step 2: Confidentialité et spécifications.**
- [ ] **Step 3: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:integration && pnpm test:e2e`.**
- [ ] **Step 4: Commit** `test(admin): parcours des paroles ; docs et confidentialité à jour`.
