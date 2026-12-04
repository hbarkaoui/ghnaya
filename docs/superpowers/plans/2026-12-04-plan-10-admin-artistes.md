# Dashboard d'administration, lot 3 : les artistes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un admin renomme un artiste, gère ses alias et fusionne deux artistes depuis `/admin/artistes`, sans qu'un nouvel import recrée l'ancien artiste ni des doublons de ses chansons.

**Architecture:** Une table `artist_redirects` (clé d'identité → artiste) que `upsertArtist` consulte avant de créer. Les écritures d'administration vivent dans `lib/admin/artists`, chacune en une transaction avec sa ligne de journal, sous un verrou consultatif exclusif ; l'import et l'approbation prennent le même verrou en mode partagé. Le recalcul des colonnes de recherche et de la clé de dédoublonnage est partagé avec `search:reindex`.

**Tech Stack:** Next.js 16.4.6 (lire `node_modules/next/dist/docs/` avant d'écrire du code Next), React 19, Tailwind 4, next-intl (FR/AR), Drizzle + PostgreSQL, Better Auth, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-dashboard-admin-design.md` (§ 3, § 4.3, § 4.4, § 6, § 7, § 8, § 9).

## Global Constraints

- `/admin` est réservé aux admins : chaque page et chaque Server Action appelle elle-même `requireAdmin(retour)` ; aucune mise en page ne le fait. Une action serveur revérifie toutes ses entrées (elle s'appelle directement avec n'importe quels arguments).
- La **fusion** exige une session ouverte depuis moins d'une heure (`isRecentSignIn(await sessionStartedAt())`) ; sinon rien n'est écrit et l'écran propose « Me reconnecter ». Renommage et alias ne l'exigent pas.
- L'écriture du journal est dans la même transaction que l'action (`logAdminEvent`, `targetType: "artist"`).
- Une redirection ne porte jamais la clé d'identité d'un artiste existant, et une clé ne vise qu'un artiste.
- La fusion ne s'annule pas : la confirmation affiche le nombre de chansons déplacées et le dit.
- Mise en page : `PageMain width="wide"`, `PageHeader wide`, tableau à partir de 768 px, cartes en dessous, 50 lignes par page, filtres et page dans l'adresse. `statut` est réservé aux messages de confirmation.
- Tout texte dans `messages/fr.json` ET `messages/ar.json` (mêmes clés ; un admin se dit « مسؤول » en arabe ; un test de lexique restreint certains mots). Mise en page correcte en RTL : classes logiques (`ps-`, `ms-`, `text-start`), noms bidi isolés (`Bidi`), cibles tactiles de 44 px.
- Aucune nouvelle dépendance. Une seule migration : `0012`.
- TDD : chaque test est vu en échec avant le code. Avant chaque commit : `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:integration` passent (base de test : `postgres://ghanni:ghanni@localhost:5433/ghanni_test`).
- Ne jamais toucher au serveur de développement de l'utilisateur (port 3000), ni à la base `ghanni` de développement, ni à la base de production.
- Commits en français, au format du dépôt (`feat(admin): …`), terminés par la ligne `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

---

### Task 1: Redirections d'artistes (import et approbation)

**Files:**
- Create: `src/lib/catalog/artistRedirects.ts`, `drizzle/0012_artist_redirects.sql` (généré : `pnpm db:generate --name artist_redirects`)
- Modify: `src/lib/db/schema.ts`, `src/lib/catalog/artists.ts`, `src/lib/moderation/revisionWrite.ts` (`approveRevision`), `src/lib/admin/songs.ts` (`publishSong`), `tests/integration/helpers.ts` si `resetDb` énumère les tables
- Test: `tests/integration/artistRedirects.test.ts`

**Interfaces:**
- Produces :

```ts
// lib/db/schema.ts
export const artistRedirects = pgTable(
  "artist_redirects",
  {
    identityKey: text("identity_key").primaryKey(),
    artistId: uuid("artist_id").notNull().references(() => artists.id, { onDelete: "cascade" }),
    /** Artiste absorbé par une fusion : son adresse `/artiste/<id>` renvoie vers `artistId`. */
    oldArtistId: uuid("old_artist_id"),
  },
  (t) => [index("artist_redirects_artist_idx").on(t.artistId), index("artist_redirects_old_idx").on(t.oldArtistId)],
);

// lib/catalog/artistRedirects.ts (pas de `server-only` : les imports s'en servent)
/**
 * Verrou consultatif des clés d'artistes, tenu jusqu'à la fin de la transaction. L'import et l'approbation le
 * prennent partagé ; renommage, alias et fusion le prennent exclusif. À prendre AVANT tout verrou de ligne.
 */
export function lockArtistKeys(tx: Executor, mode: "shared" | "exclusive"): Promise<void>;
// pg_advisory_xact_lock_shared / pg_advisory_xact_lock (hashtext('artist_keys'))

/** Pose la redirection, sauf si la clé est vide, portée par un artiste, ou déjà redirigée (la première reste). */
export function addRedirect(tx: Executor, identityKey: string, artistId: string, oldArtistId: string | null): Promise<void>;
// INSERT ... SELECT ... WHERE NOT EXISTS (SELECT 1 FROM artists WHERE identity_key = $key) ON CONFLICT DO NOTHING

/** L'artiste qui a absorbé `oldArtistId` ; nul s'il n'y en a pas. */
export function redirectTargetOf(db: Executor, oldArtistId: string): Promise<string | null>;

/** Une proposition qui cite un artiste disparu le remplace par celui qui l'a absorbé, ou le recrée par son nom (`id` nul). */
export function redirectGoneArtists(tx: Executor, payload: ProposalPayload): Promise<ProposalPayload>;
```

Comportement :
- `upsertArtist(db, input)` passe dans `db.transaction` : `lockArtistKeys(tx, "shared")` ; si aucun artiste ne porte la clé mais qu'une redirection la porte, renvoyer `{ id, identityKey, names }` **de l'artiste visé** (sa clé à lui), sans modifier aucune de ses colonnes ; sinon le code actuel.
- `approveRevision` : `lockArtistKeys(tx, "shared")` en première instruction de sa transaction (avant `FOR UPDATE` sur la proposition), puis `redirectGoneArtists` sur `revision.payload`, et tout le reste utilise la proposition ainsi réécrite.
- `publishSong` : `lockArtistKeys(tx, "shared")` en première instruction (il verrouille la chanson avant d'appeler `approveRevision`).

Tests (au moins) :
- une redirection `"saber rebai" → B` : `upsertArtist({ nameLatin: "Saber Rebai" })` renvoie B avec la clé de B, ne crée rien et ne change ni noms ni alias de B ;
- un artiste qui porte la clé passe avant la redirection ;
- `runPublicDomainImport` ou `upsertSong` après redirection : la clé de dédoublonnage est celle de l'artiste visé, aucun doublon ;
- `addRedirect` : ignore une clé vide, une clé d'artiste existant, une clé déjà redirigée ;
- `approveRevision` d'une proposition qui cite un `id` supprimé avec redirection (`old_artist_id`) : la chanson cite l'artiste visé, une seule fois même si la proposition citait les deux ; sans redirection, l'artiste est recréé par son nom, sans erreur ;
- verrou : tandis qu'une transaction tient `lockArtistKeys(tx, "exclusive")`, `upsertArtist` attend sa fin (même technique que le test de concurrence de `approve.test.ts`).

---

### Task 2: Renommer, alias et fusion (écritures et journal)

**Files:**
- Create: `src/lib/catalog/songIndex.ts`, `src/lib/admin/artistNames.ts` (pur), `src/lib/admin/artists.ts` (`server-only`)
- Modify: `scripts/reindexSearch.ts` (utiliser `songIndex`, comportement inchangé), `src/types/admin.ts`, `src/components/admin/JournalEntry.tsx`, `messages/fr.json`, `messages/ar.json`
- Test: `tests/unit/admin/artistNames.test.ts`, `tests/integration/adminArtists.test.ts`, `tests/integration/adminArtistMerge.test.ts` ; `tests/integration/reindexSearch.test.ts` reste vert sans modification

**Interfaces:**
- Consumes: `lockArtistKeys`, `addRedirect`, `artistRedirects` (tâche 1) ; `artistIdentityKey`, `upsertArtist` ; `artistSearchColumns`, `songSearchColumns` ; `songDedupeKey` ; `logAdminEvent`, `Actor` ; `ARTIST_NAME_MAX_LENGTH` de `lib/contribution/validate` ; `detectScript` ; `normalizeLatin`.
- Produces :

```ts
// lib/admin/artistNames.ts
export interface ArtistNameInput { nameAr: string | null; nameLatin: string | null }
/** Espaces réduits, octet nul retiré ; une chaîne vide ou absente donne "". */
export function cleanArtistName(raw: unknown): string;
export type NamesError = "missing" | "tooLong" | "arNotArabic" | "latinHasArabic" | "unusable";
export function parseArtistNames(rawAr: unknown, rawLatin: unknown):
  { ok: true; names: ArtistNameInput } | { ok: false; error: NamesError };
// missing : les deux vides ; tooLong : plus de ARTIST_NAME_MAX_LENGTH ; arNotArabic : detectScript(ar) === "latin" ;
// latinHasArabic : detectScript(latin) !== "latin" ; unusable : normalizeLatin du nom d'identité (latin, sinon arabe) vide.

// lib/admin/artists.ts
export type RenameResult =
  | { ok: true; collisions: string[] }
  | { ok: false; error: "notFound" | "unchanged" }
  | { ok: false; error: "keyTaken"; artistId: string };
export function renameArtist(db: Db, actor: Actor, artistId: string, names: ArtistNameInput): Promise<RenameResult>;

export type AliasResult =
  | { ok: true }
  | { ok: false; error: "notFound" | "already" | "invalid" }
  | { ok: false; error: "keyTaken"; artistId: string };
export function addArtistAlias(db: Db, actor: Actor, artistId: string, alias: string): Promise<AliasResult>;
export function removeArtistAlias(db: Db, actor: Actor, artistId: string, alias: string): Promise<"removed" | "notFound">;

export type MergeResult =
  | { ok: true; songIds: string[]; collisions: string[] }
  | { ok: false; error: "notFound" | "same" };
export function mergeArtists(db: Db, actor: Actor, input: { keepId: string; mergedId: string }): Promise<MergeResult>;
```

`songIndex.ts` : sortir de `reindexSearch` le calcul d'une ligne (colonnes de recherche, clé de dédoublonnage, détection d'une clé déjà prise pour les sources autres que `contribution`) sous la forme d'une fonction partagée qui **calcule** et laisse l'appelant écrire. `reindexSearch` continue de ne toucher ni `updated_at` ni le verrou.

Les trois écritures commencent par `lockArtistKeys(tx, "exclusive")`, puis verrouillent l'artiste (`FOR UPDATE`). Un identifiant mal formé ou inconnu donne `notFound`.

**Recalcul des chansons d'un artiste** (toutes celles qui le citent, retirées comprises, verrouillées par identifiant croissant) : colonnes de recherche et `updated_at = now()` ; pour le renommage et la fusion, aussi `dedupe_key`. L'artiste principal est le premier par `position`. **Collision** (clé déjà prise par une autre chanson de la même source, hors `contribution`) : la chanson garde son ancienne clé, **les deux** passent à `import_locked = true`, et les identifiants des chansons gardées sur leur ancienne clé sont renvoyés dans `collisions`.

`renameArtist` :
1. noms identiques → `unchanged` ;
2. nouvelle clé `artistIdentityKey(names)` portée par un autre artiste, ou redirigée vers un autre → `keyTaken` avec cet artiste ; rien n'est écrit ;
3. les anciens noms qui diffèrent des deux nouveaux rejoignent les alias ; les alias égaux à un nouveau nom disparaissent ;
4. écrire noms, `identity_key`, alias, colonnes de recherche ; supprimer la redirection de la nouvelle clé ; `addRedirect` (sans `oldArtistId`) pour l'ancienne clé et la clé de chaque ancien nom, sauf si égale à la nouvelle ;
5. recalcul des chansons ; journal `artist_renamed`, `details: { before: ArtistNameInput, after: ArtistNameInput, count, collisions }`.

`addArtistAlias` : alias nettoyé (`cleanArtistName`) ; vide, trop long ou clé `normalizeLatin` vide → `invalid` ; égal à un nom ou à un alias → `already` ; clé d'un autre artiste ou redirigée vers un autre → `keyTaken` ; sinon ajouter, `addRedirect` si la clé diffère de celle de l'artiste, recalculer les colonnes de recherche de l'artiste et de ses chansons (pas les clés de dédoublonnage), journal `artist_alias_added`, `details: { alias }`.

`removeArtistAlias` : alias absent → `notFound` ; le retirer ; supprimer la redirection de sa clé (vers cet artiste) sauf si un nom ou un autre alias restant a la même clé, ou si c'est la clé de l'artiste ; mêmes recalculs ; journal `artist_alias_removed`, `details: { alias }`.

`mergeArtists` (B = `mergedId`, A = `keepId`), en une transaction, après le verrou et `FOR UPDATE` des deux artistes (par identifiant croissant) :
1. `song_artists` : pour une chanson citant les deux, la ligne de A prend le rôle `main` si l'une des deux l'avait et la plus petite des deux positions, celle de B est supprimée ; les autres lignes de B passent à A ;
2. noms et alias de B ajoutés aux alias de A, sans doublon ni les noms de A ; colonnes de recherche de A ;
3. redirections de B : `artist_id = A`, `old_artist_id = COALESCE(old_artist_id, B)` (une fusion antérieure garde son adresse) ;
4. propositions `pending` dont `payload->'artists'` cite B : B remplacé par A (identifiant et noms de A), une seule occurrence si A y était déjà ;
5. supprimer B ;
6. `addRedirect(tx, clé, A, B)` pour la clé d'identité de B et la clé de chacun de ses deux noms ;
7. recalcul des chansons déplacées (celles qui citaient B) ;
8. journal `artists_merged`, `targetId: A`, `details: { mergedId: B, mergedName, count, songIds, collisions }`.

Journal : ajouter les quatre actions à `ADMIN_ACTIONS` ; messages `admin.journal.actions.*` (« Artiste renommé », « Alias ajouté », « Alias retiré », « Artistes fusionnés »). `JournalEntry` : la cible artiste devient un lien `/admin/artistes/<id>` quand elle existe ; lignes en plus selon `details` : renommage « Avant : … — après : … » (noms joints par « · »), alias « Alias : … », fusion « Absorbé : <mergedName> » et « n chansons déplacées », et « n doublons probables » s'il y a des collisions. Le contrôle des détails reste défensif (`unknown`).

Tests (au moins) :
- renommage puis import (LRCLIB ou domaine public) sous l'ancien nom : aucun nouvel artiste, aucune chanson en double ; l'ancien nom retrouve la chanson dans la recherche ;
- renommage vers la clé d'un autre artiste, ou vers une clé redirigée ailleurs : `keyTaken`, rien d'écrit ; renommage de retour à l'ancien nom : permis, la redirection disparaît ;
- alias ajouté puis importé ; alias retiré : l'import recrée un artiste ;
- fusion puis import sous le nom de B (latin, puis arabe seul) : tout arrive sur A ;
- chanson citant les deux (A invité et B principal) : une seule ligne, `main`, position 0, clé de dédoublonnage de A ;
- collision de titres : ancienne clé gardée, les deux verrouillées, listée ; un nouvel import n'écrase aucune des deux ;
- proposition en attente citant B puis approuvée ; proposition citant A et B ;
- fusions en chaîne (D dans B, puis B dans A) : `redirectTargetOf(D)` et `redirectTargetOf(B)` donnent A, import des trois noms vers A ;
- un journal refusé (acteur inconnu) annule tout ;
- `mergeArtists` avec deux fois le même identifiant → `same`.

---

### Task 3: Liste, fiche et adresse d'un artiste absorbé

**Files:**
- Create: `src/lib/admin/artistFilters.ts` (pur), `src/lib/admin/artistQueries.ts` (`server-only`), `src/app/admin/artistes/page.tsx`, `src/app/admin/artistes/[id]/page.tsx`, `src/components/admin/ArtistTable.tsx`
- Modify: `src/lib/catalog/artistSuggestions.ts` (exporter les conditions de recherche d'un nom), `src/components/admin/AdminTabs.tsx` (onglet « Artistes » après « Chansons »), `src/app/artiste/[id]/page.tsx`, `messages/fr.json`, `messages/ar.json`
- Test: `tests/unit/admin/artistFilters.test.ts`, `tests/integration/adminArtistQueries.test.ts`

**Interfaces:**
- Consumes: `ADMIN_PAGE_SIZE` ; `first`, `parsePage` de `lib/admin/userFilters` ; `artistRedirects`, `redirectTargetOf` (tâche 1) ; `songDedupeKey` ; `requireAdmin`.
- Produces (utilisées par la tâche 4) :

```ts
// lib/admin/artistFilters.ts
export interface AdminArtistFilters { q: string; page: number }
export function parseArtistFilters(raw: Record<string, string | string[] | undefined>): AdminArtistFilters;
export function adminArtistsHref(filters: AdminArtistFilters): string; // /admin/artistes?q=&page=

// lib/admin/artistQueries.ts
export interface AdminArtistRow { id: string; nameAr: string | null; nameLatin: string | null; aliasCount: number; songCount: number }
export function listAdminArtists(db: Db, filters: AdminArtistFilters):
  Promise<{ items: AdminArtistRow[]; total: number; lastPage: number }>;
export interface AdminArtist {
  id: string; nameAr: string | null; nameLatin: string | null;
  /** `fromMerge` : une redirection issue d'une fusion porte la clé de cet alias. */
  aliases: { name: string; fromMerge: boolean }[];
  songCount: number; // toutes, retirées comprises
}
export function getAdminArtist(db: Db, id: string): Promise<AdminArtist | null>; // nul : mal formé ou inconnu
export interface DuplicateSong { id: string; titleAr: string | null; titleLatin: string | null; source: SongSource }
/** Chansons publiées et importées dont l'artiste est principal, groupées par même titre et même source (2 au moins). */
export function probableDuplicates(db: Db, artistId: string): Promise<DuplicateSong[][]>;
```

Liste : recherche sur noms et alias (mêmes colonnes et normalisation que l'autocomplétion des artistes ; une saisie qui ne donne aucune condition montre tout), tri par nom (`coalesce(name_latin, name_ar), id`), colonnes nom arabe, nom latin, alias (nombre), chansons (nombre) ; le nom est un lien vers la fiche ; pagination ; état vide. Suivre `SongTable` et `/admin/chansons/page.tsx` pour la structure, les rôles ARIA en cartes et le RTL.

Fiche (`notFound()` si inconnu) : `PageHeader variant="sub"` retour `/admin/artistes` ; noms ; alias en liste (les « issus d'une fusion » sont marqués) ; nombre de chansons avec lien vers `/admin/chansons?artiste=<id>` ; lien « Voir la page publique » (`/artiste/<id>`) s'il a une chanson publiée ; section « Doublons probables » seulement si `probableDuplicates` en trouve, chaque chanson liée à `/admin/chansons/<id>`, avec la consigne « Retirez à la main la version en trop. ». Les formulaires viennent à la tâche 4.

`/artiste/[id]` : si `getArtistPage` ne renvoie rien et que `redirectTargetOf(id)` donne un artiste, `redirect(artistHref(cible, page))` (lire la doc Next sur `redirect` dans un composant serveur ; pas de redirection permanente). Sinon la 404 actuelle.

Tests (au moins) : filtres (valeurs inconnues ignorées, adresse) ; liste (recherche par alias, par nom arabe, arabizi, tri, pagination, compte des chansons d'un artiste sans chanson = 0) ; `getAdminArtist` (`fromMerge` vrai après `mergeArtists`, faux pour un alias ajouté) ; `probableDuplicates` (collision issue d'une fusion trouvée ; chanson retirée et contribution ignorées ; artiste invité ignoré).

---

### Task 4: Renommage, alias et fusion à l'écran

**Files:**
- Create: `src/app/actions/adminArtists.ts`, `src/components/admin/ArtistRename.tsx`, `src/components/admin/ArtistAliases.tsx`, `src/components/admin/ArtistMerge.tsx`
- Modify: `src/app/admin/artistes/[id]/page.tsx`, `messages/fr.json`, `messages/ar.json`
- Test: `tests/integration/adminArtistActions.test.ts`

**Interfaces:**
- Consumes: `renameArtist`, `addArtistAlias`, `removeArtistAlias`, `mergeArtists`, `parseArtistNames`, `cleanArtistName` (tâche 2) ; `getAdminArtist`, `listAdminArtists` (tâche 3) ; `AdminFormState` de `app/actions/admin` ; `Result` de `components/admin/AccountForms` ; `requireAdmin`, `isRecentSignIn`, `sessionStartedAt` ; `DoneToast`.
- Produces :

```ts
// app/actions/adminArtists.ts
export interface ArtistFormState extends AdminFormState { takenBy: string | null }
export function renameArtistAction(artistId: string, previous: ArtistFormState, formData: FormData): Promise<ArtistFormState>; // champs nameAr, nameLatin
export function addAliasAction(artistId: string, previous: ArtistFormState, formData: FormData): Promise<ArtistFormState>;     // champ alias
export function removeAliasAction(artistId: string, previous: ArtistFormState, formData: FormData): Promise<ArtistFormState>;  // champ alias
export function mergeArtistsAction(keepId: string, mergedId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState>;
```

Chaque action : `requireAdmin("/admin/artistes/<id>")` avant tout ; artiste de la page inconnu → `notFound()` ; erreurs traduites, `attempt` + 1 ; succès → `revalidatePath("/", "layout")` et `done`. `mergeArtistsAction` : session ancienne → `reauth: true`, rien d'écrit ; `mergedId` disparu → erreur « Cet artiste n'existe plus. » ; `same` → erreur ; succès → `redirect("/admin/artistes/<keepId>?statut=merged")`. Le `retour` de « Me reconnecter » garde `?absorber=<mergedId>`.

Écrans de la fiche :
- **Renommer** : deux champs (nom arabe `dir="rtl" lang="ar"`, nom latin `dir="ltr"`), bouton « Enregistrer les noms » ; texte « L'ancien nom reste reconnu comme alias. » ; après un renommage avec collisions, le message dit « Renommé. n doublons probables à retirer. » ; `keyTaken` : « Un autre artiste porte déjà ce nom. » avec un lien « Fusionner avec cet artiste » vers `/admin/artistes/<takenBy>?absorber=<id courant>`.
- **Alias** : champ et bouton « Ajouter l'alias » ; chaque alias a un bouton « Retirer » dont le nom accessible contient l'alias ; pour un alias `fromMerge`, une confirmation en deux temps affiche « Sans cet alias, un nouvel import pourra recréer l'ancien artiste. » (modèle : `SongRemoval`, focus compris). `keyTaken` : même lien de fusion.
- **Fusionner** : titre « Absorber un autre artiste » ; formulaire GET `?doublon=<recherche>` listant au plus 10 candidats (`listAdminArtists`, l'artiste courant exclu) avec un lien « Choisir » vers `?absorber=<id>`. Avec `?absorber=` valide, connu et différent : panneau de confirmation (noms de B et de A, « n chansons seront déplacées vers cet artiste. », « La fusion ne s'annule pas. »), bouton « Fusionner définitivement », lien « Annuler » vers la fiche. Un `absorber` inconnu ou égal à l'artiste est ignoré. Double envoi : un seul envoi par confirmation (même garde que `SongBulk`).
- `?statut=merged` : `DoneToast` « Artistes fusionnés. » ; les doublons probables s'affichent dans leur section.

Tests (au moins) : visiteur renvoyé à la connexion, membre et modérateur « introuvable », pour les quatre actions, sans rien écrire ; fusion avec session de plus d'une heure : `reauth`, rien d'écrit ; chaque erreur traduite ; succès et ligne de journal ; arguments hostiles (identifiants mal formés, champs absents ou non textuels).

Vérifier à l'écran dans un navigateur (base de test, port 3100 ou autre port libre, jamais 3000) à 1280 px et à largeur de téléphone, en français et en arabe.

---

### Task 5: Confidentialité, specs, parcours et mesures

**Files:**
- Modify: `src/app/a-propos/confidentialite/fr.tsx`, `src/app/a-propos/confidentialite/ar.tsx`, `docs/superpowers/specs/2026-12-04-dashboard-admin-design.md`, `docs/superpowers/specs/2026-11-18-plateforme-paroles-design.md`, `docs/exploitation/mise-en-production.md` (§ 2)
- Create: `tests/e2e/admin-artists.spec.ts`

Confidentialité (fr et ar, les deux passages du journal et la finalité « modérer le catalogue ») : ajouter, sans rien retirer, « le renommage, les alias et la fusion d'artistes » aux gestes journalisés (liste d'introduction et liste des durées), et « et des changements sur les artistes » à la finalité. La date « Version du 4 décembre 2026 » ne change pas.

Specs : lot 3 marqué implémenté ; § 6 complété de ce qui a été décidé ici : verrou consultatif (partagé pour import et approbation), redirections posées aussi pour les deux noms de l'artiste absorbé, `old_artist_id` d'une fusion antérieure conservé, proposition citant un artiste disparu réécrite à l'approbation, doublons probables calculés sur la fiche, fusion lancée depuis la fiche de l'artiste gardé. Spec principale : table `artist_redirects` au § 5, pages `/admin/artistes` au § 4.4.
Mise en production § 2 : « Le dashboard d'admin, lot 3, ajoute `drizzle/0012_artist_redirects.sql` : à appliquer **avant** de fusionner dans `main`. » Dire aussi de ne pas fusionner d'artistes pendant un import.

Parcours e2e (1280 px) : un admin cherche un artiste, ajoute un alias, renomme, fusionne un doublon (créé par le test), voit le message et les chansons déplacées, ouvre le journal ; `/artiste/<ancien id>` mène à l'artiste gardé ; un passage en arabe et à largeur de téléphone sur la liste et la fiche. Le test retire ce qu'il crée.

Mesures, sur une base jetable (`ghanni_bench`, créée, migrée puis supprimée) avec environ 48 000 chansons et 3 000 artistes synthétiques, dont un à environ 900 chansons : p95 de la liste (sans recherche, avec recherche, page 40) sur 30 essais, cible < 300 ms ; durée d'un `mergeArtists` de l'artiste à 900 chansons et d'un `renameArtist` du même. Noter les chiffres dans le rapport ; ne pas les inventer.

Vérifications finales : `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:integration`, `pnpm test:e2e`.
