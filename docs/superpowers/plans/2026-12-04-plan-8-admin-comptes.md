# Admin, lot 1 : accès, comptes, journal — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Un admin gère les comptes depuis `/admin`, et chaque geste d'administration est journalisé.

**Architecture:** Nouvelle table `admin_events`. `lib/admin` compose les écritures existantes de `lib/account` dans une transaction avec la ligne de journal ; les Server Actions (`app/actions/admin.ts`) vérifient droit, connexion récente et entrées ; les pages sous `app/admin` ne font qu'afficher.

**Tech Stack:** Next.js 16.4.6 (App Router, Server Actions), React 19, Drizzle + PostgreSQL, Better Auth, next-intl (fr/ar), Tailwind 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-dashboard-admin-design.md` (§ 3, § 4, § 7, § 9). Lots 2 et 3 hors de ce plan.

## Global Constraints

- **Ce Next.js diffère de vos souvenirs** (`AGENTS.md`) : lire le guide concerné dans `node_modules/next/dist/docs/` avant d'écrire du code Next.
- `/admin` : admins seulement. Visiteur → connexion (`requireUser`) ; non-admin → `notFound()`. Chaque page et chaque Server Action vérifie elle-même ; jamais dans une mise en page.
- Un compte admin ne peut être modifié, suspendu ou fermé depuis `/admin` ; la condition est dans l'écriture elle-même. Le rôle « admin » ne se donne qu'en ligne de commande.
- Connexion récente : session **créée** depuis moins de 60 minutes, pour rôles, suspension, rétablissement, fermeture.
- L'écriture du journal est dans la même transaction que l'action. Le journal garde des identifiants ; seule la fermeture d'un compte garde l'adresse dans `details`. Conservation : 365 jours.
- Listes : 50 lignes par page, filtres et page dans l'adresse. Pages en `PageMain width="wide"` : tableau à partir de 768 px, cartes en dessous.
- Tout texte d'interface est dans `messages/fr.json` **et** `messages/ar.json` (même clés) ; mise en page compatible droite à gauche (classes logiques `ps-`/`pe-`/`start`/`end`).
- Aucune dépendance nouvelle. Commentaires et textes en français, comme le code voisin. Réutiliser les composants et helpers existants.
- Vérifications avant chaque commit : `pnpm typecheck && pnpm lint && pnpm test && pnpm test:integration`. La base de test est `postgres://ghanni:ghanni@localhost:5433/ghanni_test` (PostgreSQL local, déjà lancé ; pas de Docker).
- Terminer chaque message de commit par la ligne : `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`

---

### Task 1: Journal d'administration (table, écriture, lecture, conservation)

**Files:**
- Modify: `src/lib/db/schema.ts` (fin de fichier)
- Create: `drizzle/0011_admin_events.sql` + méta (par `pnpm db:generate --name admin_events`)
- Create: `src/lib/admin/events.ts`
- Modify: `src/lib/retention/retention.ts` (`RETENTION_DAYS`, `RetentionResult`, `runRetention`)
- Modify: `src/app/a-propos/confidentialite/fr.tsx` et `ar.tsx`
- Modify: `docs/superpowers/specs/2026-11-18-plateforme-paroles-design.md` (§ 5)
- Modify: `tests/integration/helpers.ts` (ajouter `admin_events` au `TRUNCATE`), `scripts/seed-fixtures.ts` (idem)
- Test: `tests/integration/adminEvents.test.ts`

**Interfaces — Produces:**

```ts
export const ADMIN_PAGE_SIZE = 50;
export const ADMIN_ACTIONS = ["roles_changed", "user_suspended", "user_unsuspended", "user_closed", "songs_removed", "songs_restored"] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];
export const ADMIN_TARGETS = ["user", "song", "artist"] as const;
export type AdminTarget = (typeof ADMIN_TARGETS)[number];
export type Actor = { via: "dashboard"; actorId: string } | { via: "cli" };
export interface AdminEventInput { action: AdminAction; targetType: AdminTarget; targetId: string | null; details?: Record<string, unknown> }
export function logAdminEvent(db: Executor, actor: Actor, event: AdminEventInput): Promise<void>
export interface AdminEventRow {
  id: string; createdAt: Date; via: "dashboard" | "cli";
  actorName: string | null;          // nul : ligne de commande, ou compte supprimé
  action: AdminAction; targetType: AdminTarget; targetId: string | null;
  targetName: string | null;         // nom du compte ou titre de la chanson, lu à l'affichage ; nul s'il n'existe plus
  details: Record<string, unknown>;
}
export function listAdminEvents(db: Db, filter: { targetType: AdminTarget | null; page: number }): Promise<{ items: AdminEventRow[]; total: number; lastPage: number }>
```

Schéma :

```ts
// Dashboard d'admin, lot 1 : journal des actions d'administration (spec 2026-12-04 § 4.4).
export const adminViaEnum = pgEnum("admin_via", ["dashboard", "cli"]);
export const adminTargetEnum = pgEnum("admin_target", ADMIN_TARGETS);

export const adminEvents = pgTable(
  "admin_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Nul pour la ligne de commande, ou une fois le compte de l'admin supprimé.
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    via: adminViaEnum("via").notNull(),
    action: text("action").$type<AdminAction>().notNull(),
    targetType: adminTargetEnum("target_type").notNull(),
    // Sans clé étrangère : la trace survit à sa cible. Nul pour un retrait en masse (identifiants dans `details`).
    targetId: uuid("target_id"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [index("admin_events_date_idx").on(t.createdAt)],
);
```

Les listes `ADMIN_ACTIONS` et `ADMIN_TARGETS` et leurs types vivent dans `src/types/admin.ts` (comme `types/report.ts`), importés par le schéma en chemin relatif et réexportés par `lib/admin/events.ts`.

- [ ] **Step 1: test qui échoue** — `tests/integration/adminEvents.test.ts` :
  - `logAdminEvent` puis `listAdminEvents` : du plus récent au plus ancien ; `actorName` = nom de l'acteur, `targetName` = nom du compte visé ; `via: "cli"` → `actorName` nul.
  - cible supprimée (`db.delete(users)`) → `targetName` nul, la ligne reste ; acteur supprimé → `actorName` nul.
  - cible `song` : `targetName` = `coalesce(title_ar, title_latin)`.
  - filtre `targetType` ; 51 événements → `lastPage` 2, page 2 contient 1 ligne.
  - dans une transaction annulée (`db.transaction` qui lève après `logAdminEvent`), rien n'est écrit.
  - `runRetention(db, { now })` : une ligne de 366 jours est effacée, une de 364 jours reste ; le résultat porte `adminEvents: 1`.
- [ ] **Step 2:** `pnpm test:integration tests/integration/adminEvents.test.ts` → FAIL (module absent).
- [ ] **Step 3:** schéma, `pnpm db:generate --name admin_events` (relire le SQL produit), `lib/admin/events.ts`, rétention (`RETENTION_DAYS.adminEvents: 365`, suppression par `created_at`). La base de test est migrée par `tests/integration/globalSetup.ts`.
- [ ] **Step 4:** confidentialité : dans `fr.tsx`, section « Combien de temps », ajouter la puce `<li>le journal des gestes d&rsquo;administration (rôle, suspension, fermeture, retrait) : un an ; après la fermeture d&rsquo;un compte par un administrateur, il en garde l&rsquo;adresse pendant ce délai, pour répondre à une contestation ;</li>` ; dans la section qui décrit les données enregistrées, mentionner ce journal d'une phrase ; mettre à jour la date de dernière mise à jour de la page si elle en affiche une. Traduction équivalente dans `ar.tsx`.
- [ ] **Step 5:** spec principale § 5 : ajouter la table `admin_events(id, actor_id null, via: dashboard|cli, action, target_type: user|song|artist, target_id null, details jsonb, created_at)` avec la mention *(04/12/2026, dashboard d'admin lot 1)*.
- [ ] **Step 6:** vérifications complètes, puis commit `feat(admin): journal des actions d'administration`.

---

### Task 2: Écritures sur les comptes, gardées et journalisées (dashboard et ligne de commande)

**Files:**
- Create: `src/lib/admin/accounts.ts`
- Modify: `src/lib/account/roles.ts`, `src/lib/account/sanctions.ts` (seulement : accepter `Executor` là où `Db` est demandé, si nécessaire)
- Modify: `src/lib/moderation/bulk.ts` (`runBulk` journalise)
- Modify: `scripts/user-role.ts`, `scripts/user-suspend.ts`
- Test: `tests/integration/adminAccounts.test.ts`, `tests/integration/bulkRemoval.test.ts`

**Interfaces — Consumes:** `Actor`, `logAdminEvent` (tâche 1) ; `setUserRoles`, `suspendUser`, `liftSuspension`, `closeUser`, `RoleChange`, `SanctionedUser` (`lib/account`).

**Produces** (`src/lib/admin/accounts.ts`) :

```ts
export type AccountError = "notFound" | "isAdmin";
export interface RoleState { globalRole: GlobalRole; isAnimator: boolean }
export function userIdByEmail(db: Executor, email: string): Promise<string | null>
export function changeRoles(db: Db, actor: Actor, userId: string, change: RoleChange):
  Promise<{ ok: true; email: string; before: RoleState; after: RoleState } | { ok: false; error: AccountError }>
export function suspendAccount(db: Db, actor: Actor, userId: string, reason: string):
  Promise<{ ok: true; user: SanctionedUser } | { ok: false; error: AccountError }>
export function liftAccount(db: Db, actor: Actor, userId: string):
  Promise<{ ok: true; user: SanctionedUser } | { ok: false; error: AccountError }>
export function closeAccount(db: Db, actor: Actor, userId: string, reason: string):
  Promise<{ ok: true; user: SanctionedUser } | { ok: false; error: AccountError } | { ok: false; error: "lastAnimator"; clubs: ClubRef[] }>
```

Cœur commun (à suivre) :

```ts
/** Verrouille le compte visé. Depuis `/admin`, un compte admin est intouchable (spec § 4.2). */
async function lockTarget(tx: Tx, actor: Actor, userId: string) {
  const [row] = await tx
    .select({ email: users.email, globalRole: users.globalRole, isAnimator: users.isAnimator })
    .from(users).where(eq(users.id, userId)).for("update");
  if (!row) return { ok: false as const, error: "notFound" as const };
  if (actor.via === "dashboard" && row.globalRole === "admin") return { ok: false as const, error: "isAdmin" as const };
  return { ok: true as const, row };
}
```

Règles :
- `changeRoles` depuis le dashboard avec `change.globalRole === "admin"` → `{ ok: false, error: "isAdmin" }`, rien écrit. Aucune valeur changée → `ok`, sans ligne de journal. Journal : `roles_changed`, `details: { before, after }`.
- `suspendAccount` : `user_suspended`, `{ reason }`. `liftAccount` : `user_unsuspended`, `{}`. `closeAccount` : `user_closed`, `{ reason, email }` ; refus « seul animateur » → rien d'écrit.
- La ligne de commande (`actor.via === "cli"`) peut agir sur un admin, comme aujourd'hui.
- Les e-mails restent à la charge de l'appelant. Les scripts gardent leurs messages et leur sortie actuels.
- `runBulk` : hors `dryRun`, dans une transaction, si au moins une chanson est touchée, journal `songs_removed` ou `songs_restored`, `targetType: "song"`, `targetId: null`, `details: { source, artistId, reason, count, songIds }`, `via: "cli"`.

- [ ] **Step 1: tests qui échouent** — `adminAccounts.test.ts` (fabriques `insertUser`, `insertClub`, `resetDb`) : pour chaque fonction : effet en base + une ligne de journal avec acteur, action, cible et `details` attendus ; dashboard sur un admin (et sur soi-même, admin) → `isAdmin`, base et journal inchangés ; dashboard `--role admin` refusé ; CLI sur un admin autorisé ; identifiant inconnu → `notFound` ; rôles inchangés → pas de ligne ; fermeture du seul animateur → `lastAnimator` avec ses clubs, compte et journal inchangés ; suspension ferme les sessions. Dans `bulkRemoval.test.ts` : retrait → une ligne avec `count` et les `songIds` ; `dryRun` et zéro chanson → aucune ligne.
- [ ] **Step 2:** lancer ces deux fichiers → FAIL.
- [ ] **Step 3:** implémenter, brancher les deux scripts (`userIdByEmail` puis la fonction ; mêmes messages d'erreur qu'aujourd'hui quand aucun compte n'a l'adresse).
- [ ] **Step 4:** essayer `DATABASE_URL=postgres://ghanni:ghanni@localhost:5433/ghanni_test MAIL_TRANSPORT=outbox pnpm user:role inconnu@example.com --animator` → « Aucun compte… ».
- [ ] **Step 5:** vérifications complètes, commit `feat(admin): écritures sur les comptes gardées et journalisées`.

---

### Task 3: Droits, connexion récente, lectures et Server Actions

**Files:**
- Modify: `src/lib/auth/permissions.ts`, `src/lib/session.ts`
- Create: `src/lib/admin/gate.ts`, `src/lib/admin/recentSignIn.ts`, `src/lib/admin/queries.ts`, `src/app/actions/admin.ts`
- Modify: `messages/fr.json`, `messages/ar.json` (bloc `admin.errors` et `admin.done`)
- Test: `tests/unit/auth/permissions.test.ts`, `tests/unit/admin/recentSignIn.test.ts`, `tests/unit/admin/userFilters.test.ts`, `tests/integration/adminQueries.test.ts`, `tests/integration/adminActions.test.ts`

**Interfaces — Consumes:** `lib/admin/accounts.ts` (tâche 2), `REASON_MAX` (`lib/account/sanctions`), `moderationEmail`, `sendMail`, `signInHref`, `isUuid`, `noAnimatorWarning`/`clubsOfEmail`.

**Produces:**

```ts
// permissions.ts
export const canAdminister = (user: CurrentUser | null): boolean => user?.globalRole === "admin";
export const canActOnAccount = (user: CurrentUser | null, target: { globalRole: GlobalRole }): boolean =>
  canAdminister(user) && target.globalRole !== "admin";
// admin/gate.ts ("server-only")
export async function requireAdmin(retour: string): Promise<CurrentUser>   // modèle : lib/moderation/gate.ts
// session.ts : la lecture de session est mise en cache et partagée avec getCurrentUser
export async function sessionStartedAt(): Promise<Date | null>             // session.session.createdAt
// admin/recentSignIn.ts
export const RECENT_SIGN_IN_MS = 60 * 60 * 1000;
export const isRecentSignIn = (startedAt: Date | null, now: Date = new Date()): boolean =>
  startedAt !== null && now.getTime() - new Date(startedAt).getTime() < RECENT_SIGN_IN_MS;
// admin/queries.ts
export interface AdminUserFilters { q: string; role: "member" | "moderator" | "admin" | "animator" | null; state: "active" | "suspended" | null; page: number }
export function parseUserFilters(raw: Record<string, string | string[] | undefined>): AdminUserFilters  // paramètres q, role, etat=actif|suspendu, page ; valeurs inconnues ignorées ; page ≥ 1
export function adminUsersHref(filters: AdminUserFilters): string          // "/admin/comptes?…", sans les valeurs par défaut
export interface AdminUserRow { id: string; name: string; email: string; globalRole: GlobalRole; isAnimator: boolean; suspendedAt: Date | null; lastActiveAt: Date }
export function listUsers(db: Db, filters: AdminUserFilters): Promise<{ items: AdminUserRow[]; total: number; lastPage: number }>  // tri : nom puis adresse ; ADMIN_PAGE_SIZE ; q cherche dans nom ou adresse (ILIKE, % _ \ échappés)
export interface AdminUserDetail extends AdminUserRow { createdAt: Date; suspensionReason: string | null; clubs: ClubMembershipRef[]; revisionCount: number; reportCount: number }
export function getAdminUser(db: Db, id: string): Promise<AdminUserDetail | null>   // nul si id non UUID ou inconnu
```

`parseUserFilters`, `adminUsersHref` et `isRecentSignIn` sont purs et testés en unitaire : les mettre dans des fichiers sans accès à la base (`src/lib/admin/userFilters.ts` pour les deux premiers).

```ts
// app/actions/admin.ts ("use server")
export interface AdminFormState { error: string | null; done: string | null; reauth: boolean; attempt: number }
export async function setRolesAction(userId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState>   // champs "moderator", "animator" : cases cochées
export async function suspendAction(userId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState>    // champ "reason"
export async function liftAction(userId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState>
export async function closeAction(userId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState>      // champs "reason", "email"
export async function reconnectAction(retour: string): Promise<void>   // signOut, revalidatePath("/", "layout"), redirect(signInHref(retour))
```

Ordre dans chaque action : `requireAdmin("/admin/comptes/<id>")` → `notFound()` si id non UUID ou compte inconnu → si `!isRecentSignIn(await sessionStartedAt())` : `{ reauth: true }`, rien écrit → validation des entrées → écriture (`lib/admin/accounts`, acteur dashboard) → e-mail (`suspendAccount` : `{kind:"suspended"}` ; lift : `"lifted"` ; close : `"closed"`) → `revalidatePath("/", "layout")`.
- Motif : obligatoire, nettoyé (`trim`), `REASON_MAX` au plus (`reasonRequired`, `reasonTooLong`).
- Fermeture : `email` saisi égal à l'adresse du compte (sans casse ni espaces) sinon `emailMismatch`. Succès → `redirect("/admin/comptes?statut=closed")`, ou `closedNoMail` si l'e-mail a échoué. `lastAnimator` : message avec les noms des clubs.
- E-mail en échec : l'action reste faite ; journaliser `console.error(JSON.stringify({ event: "admin_mail_failed", userId }))` et ajouter au message `done` la mention qu'il n'est pas parti.
- Rôles : retirer « animateur » à un compte encore dans plusieurs clubs → `done` mentionne le nombre et les noms des clubs.
- `error` et `done` sont déjà traduits (`getTranslations("admin.errors")`, `"admin.done"`).

- [ ] **Step 1: tests qui échouent.** Unitaires : `canAdminister`/`canActOnAccount` (visiteur, membre, modérateur, admin ; cible admin) ; `isRecentSignIn` (59 min vrai, 60 min faux, nul faux) ; `parseUserFilters`/`adminUsersHref`. Intégration, requêtes : recherche par nom et adresse, `%` littéral, filtres rôle et état, pagination à 51, détail avec clubs et compteurs. Intégration, actions (suivre les mocks de `tests/integration/moderationActions.test.ts`, avec en plus `sessionStartedAt` dans le mock de `@/lib/session`, `MAIL_TRANSPORT=outbox` comme `sanctions.test.ts`) : pour chacune des quatre actions : visiteur → redirection connexion ; modérateur → `NOT_FOUND` ; session d'il y a 2 h → `reauth: true` ; cible admin → erreur `isAdmin` ; dans ces quatre cas, ni la base ni le journal ne changent ; succès → effet, ligne de journal, e-mail dans la boîte. Motif vide ; adresse mal retapée.
- [ ] **Step 2:** lancer → FAIL.
- [ ] **Step 3:** implémenter. Ajouter les messages fr et ar.
- [ ] **Step 4:** vérifications complètes, commit `feat(admin): droits, connexion récente et actions sur les comptes`.

---

### Task 4: Pages des comptes

**Files:**
- Create: `src/app/admin/page.tsx` (`requireAdmin("/admin")` puis `redirect("/admin/comptes")`), `src/app/admin/comptes/page.tsx`, `src/app/admin/comptes/[id]/page.tsx`, `src/components/admin/` (`AdminTabs.tsx`, `UserFilters.tsx`, `UserTable.tsx`, `RolesForm.tsx`, `SuspendForm.tsx`, `LiftForm.tsx`, `CloseForm.tsx`, `ReauthNotice.tsx` ; regrouper les formulaires si un fichier unique reste court)
- Modify: `src/app/moi/page.tsx` (lien « Administration »), `src/lib/system/robots.ts` (`"/admin"`), `messages/fr.json`, `messages/ar.json`
- Test: `tests/unit/system/robots.test.ts` (si la liste y est attendue), `tests/e2e/admin.spec.ts`

**Interfaces — Consumes:** tout ce que produit la tâche 3 ; `ADMIN_PAGE_SIZE`.

**À reproduire (lire avant d'écrire) :** page : `src/app/moderation/page.tsx` ; sous-onglets : `components/ui/SubTabs` et `ModerationTabs` dans `components/moderation/parts.tsx` ; formulaire avec `useActionState` : `components/moderation/ReviewForm.tsx`, `NoteField.tsx`, `components/form/*` ; confirmation destructive : `components/me/DeleteAccount.tsx` ; pagination : `components/ui/Pagination` ; toast : `components/moderation/DoneToast` ; styles : `components/ui/styles.ts`. Guides Next : `node_modules/next/dist/docs/01-app/02-guides/forms.md` et `server-actions.md`.

Contenu :
- Liste : formulaire GET (`action="/admin/comptes"`) avec recherche et deux listes (rôle, état) et un bouton « Filtrer » ; nombre de comptes ; colonnes nom (lien vers la fiche), adresse, rôles (badges), état (badge « Suspendu »), dernière activité (date selon la langue). Tableau à partir de 768 px ; en dessous, chaque ligne est une carte (conserver la sémantique de tableau avec des `role` explicites si les lignes passent en `block`). État vide (`EmptyState`) avec lien « Effacer les filtres ». `statut=closed|closedNoMail` → `DoneToast`.
- Fiche : nom (`Bidi`), adresse (`dir="ltr"`), rôles, état, motif de suspension, création, dernière activité, clubs et rôle dans chacun, nombre de propositions et de signalements. Retour vers la liste. Compte inconnu → `notFound()`.
- Cible admin : pas de formulaire, la phrase « Les comptes admin se gèrent en ligne de commande. »
- Sinon : Rôles (cases « Modérateur » et « Animateur », « Enregistrer ») ; « Suspendre » (motif, obligatoire, annoncé comme envoyé au membre) **ou**, si suspendu, « Rétablir » ; « Fermer le compte » (repliée derrière un bouton, motif, adresse à retaper, avertissement irréversible).
- `state.reauth` → `ReauthNotice` : explication (« connexion de plus d'une heure ») et formulaire `reconnectAction.bind(null, "/admin/comptes/<id>")` avec bouton « Me reconnecter ». `state.error` / `state.done` annoncés (`role="alert"` / `role="status"`).
- `metadata.robots = { index: false }` sur les pages. Titres : « Administration ».
- Moi : pour `user.globalRole === "admin"` seulement, un `MenuLink` vers `/admin` dans le même groupe que Modération.

- [ ] **Step 1: test e2e qui échoue** — `tests/e2e/admin.spec.ts`, `test.use({ ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } })` (modèle `wide-screen.spec.ts`). Un seul test, une seule connexion : `signIn(page, "admin-e2e@example.com", "/")` ; `/admin` répond « introuvable » ; puis `execSync("pnpm user:role admin-e2e@example.com --role admin", { env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL_TEST ?? "postgres://ghanni:ghanni@localhost:5433/ghanni_test" } })` ; depuis « Moi », ouvrir « Administration » ; chercher `hedi@example.com` ; ouvrir la fiche ; cocher « Modérateur », enregistrer ; suspendre avec un motif ; le badge « Suspendu » apparaît ; rétablir ; retirer « Modérateur » (laisser le compte comme au départ). Vérifier l'absence de défilement horizontal du `main`. Puis `page.setViewportSize({ width: 375, height: 800 })` et cookie `locale=ar` : la liste s'affiche, `html[dir=rtl]`, pas de défilement horizontal.
- [ ] **Step 2:** `pnpm test:e2e tests/e2e/admin.spec.ts` → FAIL.
- [ ] **Step 3:** implémenter pages, composants, messages.
- [ ] **Step 4:** `pnpm test:e2e` en entier → PASS. Faire des captures de la liste et de la fiche à 1280 et 375 px en français, et à 1280 px en arabe, dans `.superpowers/sdd/2026-12-04-plan-8-admin-comptes/shots/`, et les relire.
- [ ] **Step 5:** vérifications complètes, commit `feat(admin): liste et fiche des comptes`.

---

### Task 5: Page du journal et documentation

**Files:**
- Create: `src/app/admin/journal/page.tsx`
- Modify: `src/components/admin/AdminTabs.tsx` (onglet « Journal »), `messages/fr.json`, `messages/ar.json`, `tests/e2e/admin.spec.ts`
- Modify: `docs/superpowers/specs/2026-11-18-plateforme-paroles-design.md` (§ 4.3, § 4.4), `docs/superpowers/specs/2026-12-04-dashboard-admin-design.md` (statut)
- Modify: `docs/exploitation/*.md` s'il décrit `pnpm user:role` ou `user:suspend` (ajouter que `/admin` fait de même, sauf le rôle admin)

**Interfaces — Consumes:** `listAdminEvents`, `ADMIN_TARGETS`, `AdminEventRow` (tâche 1) ; `requireAdmin` (tâche 3).

Contenu :
- `/admin/journal?cible=user|song|artist&page=` : du plus récent au plus ancien, 50 par page. Chaque ligne : date et heure, acteur (nom ; « Ligne de commande » si `via = cli` ; « un compte supprimé » sinon), action traduite, cible (lien vers la fiche si c'est un compte existant ; « un compte supprimé » s'il n'existe plus, suivi de `details.email` pour `user_closed` ; titre de la chanson ; pour un lot, « n chansons » d'après `details.count`), et détails utiles : motif, rôles avant → après. Les valeurs de `details` sont rendues en texte brut (`Bidi`). Filtre par type de cible (liens ou formulaire GET). État vide.
- Spec principale § 4.3 : la ligne Admin renvoie à `/admin` (le rôle admin restant en ligne de commande), mention *(04/12/2026)*. § 4.4 : routes `/admin`, `/admin/comptes`, `/admin/comptes/[id]`, `/admin/journal`.
- Spec du dashboard : statut « validée le 04/12/2026 ; lot 1 implémenté ».
- Confidentialité (`fr.tsx` et `ar.tsx`, ajouté après la revue de la tâche 1) : « Qui voit quoi » ne doit plus dire que l'adresse n'est affichée qu'à son titulaire (les administrateurs la voient dans `/admin`) ; « Pourquoi, et sur quelle base » et « Supprimer votre compte » mentionnent le journal (les lignes gardent un identifiant, sans nom, après la suppression) ; la puce de durée couvre aussi le rétablissement d'un compte ou d'une chanson. `tests/e2e/legal.spec.ts` reste vert.
- `/admin/journal` valide `page` (entier ≥ 1) avant `listAdminEvents`.

- [ ] **Step 1:** compléter `admin.spec.ts` : après les gestes sur Hédi, ouvrir l'onglet « Journal » : les lignes de suspension (avec son motif), de rétablissement et de changement de rôles sont là, la plus récente en premier. → FAIL.
- [ ] **Step 2:** implémenter.
- [ ] **Step 3:** `pnpm test:e2e` en entier → PASS ; documentation.
- [ ] **Step 4:** vérifications complètes, commit `feat(admin): page du journal`.
