# Plan 7 — Accueil visiteur et navigation sans compte

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un visiteur arrive sur une page de présentation illustrée qui l'amène à créer un compte ; la barre d'onglets et le plein écran demandent un compte.

**Architecture:** La mise en page racine choisit la coque (`visitor` ou `member`) et la pose sur `<html data-shell>` et dans un contexte client ; des variables CSS en déduisent les marges. Les pages réservées appellent `requireUser`. La présentation est faite de composants serveur, avec des captures PNG générées par Playwright et servies par `next/image`.

**Tech Stack:** Next.js 16.4.6, React 19, Tailwind 4, next-intl 4, Playwright, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-accueil-visiteur-design.md`

## Global Constraints

- Lire le guide utile de `node_modules/next/dist/docs/` avant d'écrire du code Next (AGENTS.md). `priority` de `next/image` est déprécié : utiliser `preload`.
- Aucune nouvelle dépendance, aucune bibliothèque d'animation, aucun outil de mesure d'audience.
- Textes dans `messages/fr.json` et `messages/ar.json`, mêmes clés ; chiffres occidentaux ; lexique vérifié par `pnpm test`.
- Classes logiques (`start`/`end`, `ms`/`me`) ; cibles de 44 px au moins (`min-h-11`).
- Contrastes AA dans les quatre thèmes ; texte à 200 % entier ; aucun défilement horizontal à 320 px.
- `robots.txt`, sitemap et `SITE_INDEXABLE` ne changent pas.
- Captures : données de démonstration et base locale seulement ; jamais de paroles protégées.
- Une seule PR. Commits terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `src/lib/auth/returnPath.ts` | option `isNew` de `signInHref` |
| `src/components/shell/ShellContext.tsx` (créé) | `ShellKind`, `ShellProvider`, `useShell` |
| `src/components/shell/VisitorHeader.tsx`, `VisitorFooter.tsx`, `SkipLink.tsx`, `useReturnPath.ts` (créés) | coque visiteur |
| `src/app/layout.tsx`, `globals.css`, `PageMain`, `PageHeader`, `RootHeaderBar`, `Toast`, `ErrorView`, `TabBar`, `StickySongBar` | adaptés à la coque |
| pages `clubs`, `playlists`, `moi`, `moi/compte`, `chanson/[id]`, `chanson/[id]/lecture`, `connexion` | accès |
| `src/components/landing/*` (créés) | présentation |
| `scripts/screenshots-landing.ts`, `public/landing/*.png` (créés) | images |

---

### Task 1: Création de compte dans le lien de connexion

**Files:**
- Modify: `src/lib/auth/returnPath.ts:40-50`, `src/app/connexion/page.tsx`, `messages/fr.json`, `messages/ar.json`
- Test: `tests/unit/auth/returnPath.test.ts`, `tests/e2e/auth.spec.ts`

**Interfaces:**
- Produces: `signInHref(retour: string, step?: "start" | "verify", options?: { isNew?: boolean }): string`. Clés `signIn.newMetaTitle`, `signIn.newTitle`, `signIn.newIntro`.

- [ ] **Step 1: Test unitaire**, à ajouter dans `describe("signInHref : lien vers la connexion avec le retour")` :

```ts
it("ajoute nouveau=1 pour une création de compte, et garde le retour sûr", () => {
  expect(signInHref("/chanson/12", "start", { isNew: true })).toBe("/connexion?retour=/chanson/12&nouveau=1");
  expect(signInHref("//exemple.com", "start", { isNew: true })).toBe("/connexion?retour=/&nouveau=1");
  expect(signInHref("/chanson/12", "start", { isNew: false })).toBe("/connexion?retour=/chanson/12");
});
```

- [ ] **Step 2:** `pnpm exec vitest run --project unit tests/unit/auth/returnPath.test.ts` → FAIL (`&nouveau=1` absent).

- [ ] **Step 3: Implémenter** :

```ts
/** … (commentaire existant) `isNew` : présente la même page comme une création de compte. */
export function signInHref(
  retour: string,
  step: keyof typeof STEPS = "start",
  { isNew = false }: { isNew?: boolean } = {},
): string {
  const encoded = encodeURIComponent(safeReturnPath(retour)).replace(/%2F/g, "/");
  return `${STEPS[step]}?retour=${encoded}${isNew ? "&nouveau=1" : ""}`;
}
```

- [ ] **Step 4: Page de connexion.** Remplacer `generateMetadata` et lire `nouveau` :

```tsx
export async function generateMetadata({ searchParams }: PageProps<"/connexion">): Promise<Metadata> {
  const t = await getTranslations("signIn");
  const isNew = (await searchParams).nouveau === "1";
  return { title: t(isNew ? "newMetaTitle" : "metaTitle"), robots: { index: false } };
}
```

```tsx
const { retour: rawRetour, error, nouveau } = await searchParams;
const isNew = nouveau === "1";
// …
<h1 className="font-display text-3xl font-semibold text-balance">{t(isNew ? "newTitle" : "title")}</h1>
<p className="text-ink-2 text-pretty">{t(isNew ? "newIntro" : "intro")}</p>
```

`signIn.noAccount` n'est rendu que si `!isNew`. Textes à ajouter dans `signIn` :

| Clé | fr | ar |
|---|---|---|
| `newMetaTitle` | Créer un compte | إنشاء حساب |
| `newTitle` | Créez votre compte | أنشئوا حسابكم |
| `newIntro` | Préparez vos playlists, chantez en plein écran et rejoignez votre club. | حضّروا قوائمكم، وغنّوا بملء الشاشة، وانضمّوا إلى ناديكم. |

- [ ] **Step 5: E2E**, dans `tests/e2e/auth.spec.ts` :

```ts
test("la création de compte change le titre, et une autre valeur est ignorée", async ({ page }) => {
  await page.goto("/connexion?retour=/&nouveau=1");
  await expect(page.getByRole("heading", { level: 1, name: "Créez votre compte" })).toBeVisible();
  await page.goto("/connexion?retour=/&nouveau=oui");
  await expect(page.getByRole("heading", { level: 1, name: "Connectez-vous" })).toBeVisible();
});
```

- [ ] **Step 6:** `pnpm test && pnpm typecheck && pnpm exec playwright test auth.spec.ts` → PASS.
- [ ] **Step 7:** `git add -A && git commit -m "feat(connexion): lien et titre de création de compte"`

### Task 2: Accès des visiteurs

**Files:**
- Modify: `src/app/clubs/(liste)/page.tsx`, `src/app/playlists/(liste)/page.tsx`, `src/app/moi/page.tsx`, `src/app/moi/compte/page.tsx`, `src/app/chanson/[id]/page.tsx`, `src/app/chanson/[id]/lecture/page.tsx`, `src/components/song/SongHero.tsx`, `src/components/shell/PageHeader.tsx`, `src/app/actions/account.ts:38`, `src/components/home/VisitorHome.tsx`, `src/app/page.tsx`, messages
- Delete: `src/components/me/SignInInvite.tsx`
- Test: `tests/e2e/visitor.spec.ts` (créé), `tests/e2e/legal.spec.ts`, `tests/e2e/song.spec.ts`, `tests/integration/actionRights.test.ts:314`

**Interfaces:**
- Consumes: `signInHref(…, { isNew })`, `requireUser(retour: string): Promise<CurrentUser>` (`@/lib/auth/gate`).
- Produces: `SongHero({ song, locale, readHref }: { song: Song; locale: string; readHref: string })`; `VisitorHome({ accountDeleted }: { accountDeleted: boolean })`.

- [ ] **Step 1: E2E**, `tests/e2e/visitor.spec.ts` :

```ts
import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

for (const path of ["/clubs", "/playlists", "/moi", "/moi/compte"]) {
  test(`${path} renvoie un visiteur à la connexion, avec le retour`, async ({ page }) => {
    await page.goto(path);
    await page.waitForURL((url) => url.pathname === "/connexion" && url.searchParams.get("retour") === path);
  });
}

test("sans compte : les paroles sont lisibles, le plein écran mène à la création de compte, puis y ramène", async ({ page }) => {
  await page.goto("/recherche?q=habaytak");
  await page.getByRole("link", { name: /^حبيتك بالصيف/ }).first().click();
  await expect(page.getByTestId("lyrics")).toBeVisible();
  const song = new URL(page.url()).pathname;
  await page.getByRole("link", { name: "Chanter" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Créez votre compte" })).toBeVisible();
  expect(new URL(page.url()).searchParams.get("retour")).toBe(`${song}/lecture`);

  await page.goto(`${song}/lecture`);
  await page.waitForURL((url) => url.pathname === "/connexion");
  await signIn(page, "plein-ecran@example.com", `${song}/lecture`);
  await expect(page.getByTestId("lyrics")).toBeVisible();
});

test("une chanson introuvable reste une 404 en plein écran", async ({ page }) => {
  const response = await page.goto("/chanson/00000000-0000-4000-8000-000000000000/lecture");
  expect(response?.status()).toBe(404);
});

test("après suppression du compte, l'accueil le confirme", async ({ page }) => {
  await page.goto("/?compte=supprime");
  await expect(page.getByRole("status").filter({ hasText: "Votre compte a été supprimé" })).toBeVisible();
});

test("l'apparence et les pages légales ramènent un visiteur à l'accueil", async ({ page }) => {
  for (const path of ["/moi/apparence", "/a-propos/conditions", "/a-propos/confidentialite", "/a-propos/droits"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "Retour" })).toHaveAttribute("href", "/");
  }
});
```

- [ ] **Step 2:** `pnpm exec playwright test visitor.spec.ts` → FAIL.

- [ ] **Step 3: Pages réservées.** Au début de chaque page, avant toute lecture :

```tsx
const user = await requireUser("/clubs"); // "/playlists", "/moi", "/moi/compte" selon la page
```

Supprimer alors `VisitorClubs`, `VisitorMe`, les branches `!user`, `accountDeleted`, les `searchParams` inutilisés de `/moi`, et les imports devenus inutiles. `SettingsList` perd sa prop `withAccount` (toujours vraie). Dans `/playlists`, `const playlists = await personalPlaylistsOf(user.id);`. Le titre de `/clubs` garde sa forme. Supprimer `SignInInvite.tsx`.

- [ ] **Step 4: Plein écran.** Dans `/chanson/[id]/lecture/page.tsx`, après `notFound()`, et corriger le commentaire « accessible sans connexion » :

```tsx
if (!song) notFound();
await requireUser(`/chanson/${song.id}/lecture`);
```

Dans `/chanson/[id]/page.tsx` :

```tsx
const [locale, t, user] = await Promise.all([getLocale(), getTranslations(), getCurrentUser()]);
const readerPath = `/chanson/${song.id}/lecture`;
const readHref = user ? readerPath : signInHref(readerPath, "start", { isNew: true });
```

Passer `readHref` à `SongHero` (dont le `Link` « Chanter » l'utilise) et à `StickySongBar`. Dans `SongHero` et `StickySongBar`, ajouter `prefetch={false}` à ce lien.

- [ ] **Step 5: Retour des visiteurs.** Dans `PageHeader`, lire l'utilisateur en tête, pour les deux variantes :

```tsx
const [t, user] = await Promise.all([getTranslations(), getCurrentUser()]);
// … variante « sub » :
// « Moi » demande un compte : un visiteur revient à l'accueil.
const backHref = !user && props.backHref === "/moi" ? "/" : props.backHref;
```

- [ ] **Step 6: Compte supprimé.** `account.ts` : `redirect(result.ok ? "/?compte=supprime" : "/moi/compte", RedirectType.replace)`. `page.tsx` :

```tsx
export default async function HomePage({ searchParams }: PageProps<"/">) {
  const user = await getCurrentUser();
  if (!user) return <VisitorHome accountDeleted={(await searchParams).compte === "supprime"} />;
```

Dans `VisitorHome`, en tête de `PageMain` :

```tsx
{accountDeleted ? (
  <p role="status" className="mb-6 rounded-lg bg-success-soft px-4 py-3 text-success">{tMe("accountDeleted")}</p>
) : null}
```

avec `const tMe = await getTranslations("me");`. Adapter `actionRights.test.ts` : `"REDIRECT /?compte=supprime"`.

- [ ] **Step 7: Textes et tests.** Retirer de `fr.json` et `ar.json` : `clubs.visitorTitle`, `clubs.visitorBody`, `clubs.signIn` (pas `clubs.join.signIn`), `me.visitorTitle`, `me.visitorBody`, `account.visitorBody`, `myPlaylists.visitorBody`, `home.visitorInviteTitle`, `home.visitorInviteBody`, après avoir vérifié par `grep` qu'aucun code ne les lit. Dans `legal.spec.ts`, le test « Moi mène aux deux pages » se connecte d'abord avec `await signIn(page, "legal@example.com", "/moi")` (importer `signIn`) et perd « pour un visiteur » dans son titre. Dans `song.spec.ts`, le test de défilement remplace le clic sur « Moi » par une autre navigation côté client (un `goto` perdrait la position, gardée en mémoire) :

```ts
await page.getByRole("link", { name: "Signaler" }).click();
await expect(page).toHaveURL(/\/signaler\//);
```

Le `goBack()` et l'assertion de position qui suivent restent.

- [ ] **Step 8:** `pnpm lint && pnpm typecheck && pnpm test && pnpm test:integration && pnpm exec playwright test visitor legal song auth` → PASS.
- [ ] **Step 9:** `git add -A && git commit -m "feat(acces): plein écran et espaces personnels réservés aux comptes"`

### Task 3: Coque visiteur

**Files:**
- Create: `src/components/shell/ShellContext.tsx`, `useReturnPath.ts`, `SkipLink.tsx`, `VisitorHeader.tsx`, `VisitorFooter.tsx`
- Modify: `src/app/layout.tsx`, `src/app/globals.css`, `PageMain.tsx`, `PageHeader.tsx`, `RootHeaderBar.tsx`, `TabBar.tsx`, `LocaleSwitcher.tsx`, `src/components/brand/Logo.tsx`, `Toast.tsx`, `ErrorView.tsx`, `StickySongBar.tsx`, messages
- Delete: `src/components/shell/SignInLink.tsx`
- Test: `tests/e2e/visitor.spec.ts`, `tests/unit/shell/shellKind.test.ts`, `home.spec.ts`, `clubs.spec.ts`, `translit.spec.ts`

**Interfaces:**
- Produces: `type ShellKind = "visitor" | "member"` et `shellFor(user: unknown): ShellKind` (`src/components/shell/shellKind.ts`, créé, sans `"use client"`) ; `ShellProvider({ kind, children })`, `useShell(): ShellKind` ; `PageMain({ width?: "content" | "wide", children })` ; `LogoName()` ; `TabBarRole = "animator" | "member"` ; `LandingHome` (Task 5) utilisera `PageMain width="wide"`.

- [ ] **Step 1: Tests.** `tests/unit/shell/shellKind.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import { shellFor } from "@/components/shell/shellKind";

describe("shellFor", () => {
  it("choisit la coque d'après la session", () => {
    expect(shellFor(null)).toBe("visitor");
    expect(shellFor({ id: "u1" })).toBe("member");
  });
});
```

Dans `visitor.spec.ts` :

```ts
test("sans compte : en-tête et pied de page, aucune barre d'onglets ; après connexion, la barre d'onglets", async ({ page }) => {
  for (const path of ["/", "/recherche", "/a-propos/droits", "/adresse-inconnue"]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(0);
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "Créer un compte" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Chercher" })).toHaveAttribute("href", "/recherche");
    await expect(page.getByTestId("visitor-footer").getByRole("link", { name: "Conditions d'utilisation" })).toBeVisible();
  }
  await page.goto("/recherche?q=sidi");
  await expect(page.getByRole("banner").getByRole("link", { name: "Créer un compte" })).toHaveAttribute(
    "href",
    "/connexion?retour=/recherche%3Fq%3Dsidi&nouveau=1",
  );
  await signIn(page, "coque@example.com", "/");
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
  await expect(page.getByTestId("visitor-footer")).toHaveCount(0);
});

test("l'en-tête visiteur tient à 320 px, texte à 200 % compris", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/recherche");
  for (const size of ["100%", "200%"]) {
    await page.addStyleTag({ content: `html { font-size: ${size} !important; }` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await expect(page.getByRole("banner").getByRole("link", { name: "Créer un compte" })).toBeInViewport({ ratio: 1 });
  }
});

test("les pages ouvertes le restent sans compte", async ({ page }) => {
  await page.goto("/rejoindre/nghw5ntz7a");
  await expect(page.getByRole("heading", { level: 1, name: "Nghanniw" })).toBeVisible();
  await page.goto("/recherche?q=habaytak");
  const song = await page.locator('main a[href^="/chanson/"]').first().getAttribute("href");
  await page.goto(`/signaler/${song!.split("/")[2]}`);
  await expect(page).toHaveURL(/\/signaler\//);
});
```

- [ ] **Step 2:** `pnpm exec vitest run --project unit tests/unit/shell && pnpm exec playwright test visitor.spec.ts` → FAIL.

- [ ] **Step 3: Contexte.**

```ts
// shellKind.ts
export type ShellKind = "visitor" | "member";
/** Coque de l'interface : barre d'onglets pour un membre, en-tête et pied de page pour un visiteur. */
export const shellFor = (user: unknown): ShellKind => (user ? "member" : "visitor");
```

```tsx
// ShellContext.tsx
"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { ShellKind } from "./shellKind";

const ShellContext = createContext<ShellKind>("member");
export const useShell = () => useContext(ShellContext);
export function ShellProvider({ kind, children }: { kind: ShellKind; children: ReactNode }) {
  return <ShellContext value={kind}>{children}</ShellContext>;
}
```

```ts
// useReturnPath.ts
"use client";
import { usePathname, useSearchParams } from "next/navigation";

/** Page où revenir après la connexion : la page courante, requête comprise ; l'accueil sans ses paramètres. */
export function useReturnPath(): string {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  if (pathname === "/") return "/";
  return query ? `${pathname}?${query}` : pathname;
}
```

`SkipLink` : déplacer le `<a href="#contenu">` de `TabBar` (avec son commentaire) dans un composant client `SkipLink()` et l'utiliser dans `TabBar` et `VisitorHeader`.

- [ ] **Step 4: Logo.** Extraire de `Logo` les deux `<span>` du nom dans `export function LogoName()` (fragment) ; `Logo` rend `<LogoMark size={size} /><LogoName />`.

- [ ] **Step 5: En-tête.**

```tsx
// VisitorHeader.tsx
"use client";
import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LogoMark, LogoName } from "@/components/brand/Logo";
import { signInHref } from "@/lib/auth/returnPath";
import { SkipLink } from "./SkipLink";
import { isTabBarHidden } from "./TabBar";
import { useReturnPath } from "./useReturnPath";

/** En-tête du visiteur, à la place de la barre d'onglets. Masqué comme elle (lecteur, connexion). */
export function VisitorHeader() {
  const t = useTranslations();
  const pathname = usePathname();
  const retour = useReturnPath();
  if (isTabBarHidden(pathname)) return null;

  return (
    <>
      <SkipLink />
      <header className="sticky top-0 z-(--z-tabbar) border-b border-line-subtle bg-page pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-14 max-w-wide items-center gap-1 px-4">
          {/* Sans place (320 px, texte à 200 %), le nom passe à la ligne et sort de la hauteur visible : le signe reste. */}
          <Link href="/" aria-label={t("app.name")} className="flex min-h-11 min-w-7 flex-1 items-center rounded-md">
            <span aria-hidden="true" className="flex h-8 flex-wrap items-center gap-x-2 overflow-hidden text-ink *:h-8 *:leading-8">
              <LogoMark size={28} className="shrink-0" />
              <LogoName />
            </span>
          </Link>
          <Link href="/recherche" aria-label={t("nav.search")} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-well">
            <Search aria-hidden="true" className="size-5" />
          </Link>
          <Link href={signInHref(retour)} className="hidden min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-medium text-link hover:bg-well md:inline-flex">
            {t("visitor.signIn")}
          </Link>
          <Link href={signInHref(retour, "start", { isNew: true })} className="inline-flex min-h-11 items-center rounded-full bg-accent px-4 text-center text-sm leading-tight font-medium text-accent-ink hover:bg-accent-hover">
            {t("visitor.signUp")}
          </Link>
        </div>
      </header>
    </>
  );
}
```

- [ ] **Step 6: Pied de page.** Dans `LocaleSwitcher`, remplacer `getLocale`/`getTranslations` par `useLocale`/`useTranslations` de `next-intl` et retirer `async` (le composant sert alors côté serveur et côté client).

```tsx
// VisitorFooter.tsx
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { signInHref } from "@/lib/auth/returnPath";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { useShell } from "./ShellContext";
import { isTabBarHidden } from "./TabBar";
import { useReturnPath } from "./useReturnPath";

const LINKS = [
  ["/moi/apparence", "me.appearance"],
  ["/a-propos/conditions", "me.terms"],
  ["/a-propos/confidentialite", "me.privacy"],
  ["/a-propos/droits", "me.rights"],
] as const;
const LINK = "inline-flex min-h-11 items-center text-sm text-ink-2 underline-offset-4 hover:text-ink hover:underline";

/** Pied de page du visiteur, en fin de zone défilante (`PageMain`) ; rien pour un membre. */
export function VisitorFooter() {
  const shell = useShell();
  const t = useTranslations();
  const pathname = usePathname();
  const retour = useReturnPath();
  if (shell === "member" || isTabBarHidden(pathname)) return null;

  return (
    <div data-testid="visitor-footer" className="mt-12 border-t border-line-subtle pb-[env(safe-area-inset-bottom)]">
      <nav aria-label={t("visitor.footerLabel")} className="mx-auto flex max-w-wide flex-wrap items-center gap-x-5 gap-y-1 px-4 py-4">
        <LocaleSwitcher />
        {LINKS.map(([href, key]) => (
          <Link key={href} href={href} className={LINK}>{t(key)}</Link>
        ))}
        <Link href={signInHref(retour)} className={LINK}>{t("visitor.signIn")}</Link>
      </nav>
    </div>
  );
}
```

- [ ] **Step 7: CSS**, dans `globals.css`, après la règle `--cover-ring` :

```css
/* Place prise par la coque : barre d'onglets du membre (bas, puis haut à 768 px) ou en-tête du visiteur. */
:root {
  --tabbar-space: calc(var(--size-tabbar) + env(safe-area-inset-bottom));
  --sub-header-top: 0px;
  --sub-header-inset: env(safe-area-inset-top);
}
@media (width >= 48rem) {
  :root {
    --tabbar-space: 0px;
    --sub-header-top: calc(var(--size-tabbar) + env(safe-area-inset-top));
    --sub-header-inset: 0px;
  }
}
html[data-shell="visitor"] {
  --tabbar-space: 0px;
  --sub-header-top: calc(3.5rem + env(safe-area-inset-top));
  --sub-header-inset: 0px;
}
```

Remplacer les deux règles `scroll-padding` de `html` par :

```css
scroll-padding-top: calc(var(--sub-header-top) + var(--sub-header-inset) + 3.5rem);
scroll-padding-bottom: var(--tabbar-space);
```

Ailleurs :
- `RootHeaderBar.tsx` : `export const SUB_HEADER_CLASS = "sticky top-(--sub-header-top) z-30 border-b border-line-subtle bg-page pt-(--sub-header-inset)";`
- `StickySongBar` : remplacer `top-0`, `pt-[env(safe-area-inset-top)]`, `md:top-(--size-tabbar)`, `md:pt-0` par `top-(--sub-header-top) pt-(--sub-header-inset)`.
- `PageMain` :

```tsx
export function PageMain({ width = "content", children }: { width?: "content" | "wide"; children: ReactNode }) {
  return (
    <main id="contenu" data-scroll className="mb-(--tabbar-space) min-h-0 w-full flex-1 overflow-y-auto overscroll-y-contain">
      {/* 1 px de plus que la zone : iOS ne rebondit que sur un contenu qui défile. */}
      <div className="flex min-h-[calc(100%+1px)] flex-col">
        <div className={`mx-auto w-full flex-1 px-4 pt-6 pb-6 md:pb-[calc(env(safe-area-inset-bottom)+1.5rem)] ${width === "wide" ? "max-w-wide" : "max-w-content"}`}>
          {children}
        </div>
        <VisitorFooter />
      </div>
    </main>
  );
}
```

- [ ] **Step 8: Branchement.** `layout.tsx` : `const shell = shellFor(user);`, `data-shell={shell}` sur `<html>`, `<ShellProvider kind={shell}>` autour de `ToastProvider`, et :

```tsx
{user ? <TabBar role={user.isAnimator ? "animator" : "member"} /> : <VisitorHeader />}
```

- `PageHeader variant="root"` : `if (!user) return null;` ; supprimer `SignInLink` et sa branche.
- `ErrorView` : `{useShell() === "member" ? <RootHeaderBar homeLabel={t("app.name")} /> : null}` (appeler le hook en tête du composant).
- `Toast` : `const shell = useShell();` et `shell === "visitor" || isTabBarHidden(pathname)`.
- `TabBar` : retirer `"visitor"` de `TabBarRole` et du commentaire.

- [ ] **Step 9: Textes**, nouvel espace `visitor` :

| Clé | fr | ar |
|---|---|---|
| `signIn` | Se connecter | تسجيل الدخول |
| `signUp` | Créer un compte | إنشاء حساب |
| `footerLabel` | Réglages et informations | الإعدادات والمعلومات |

- [ ] **Step 10: Tests existants.** `home.spec.ts` : « Se connecter » → `page.getByTestId("visitor-footer").getByRole("link", { name: "Se connecter" })`, attendu `/connexion?retour=/`. `clubs.spec.ts` : même portée pour la première assertion « Se connecter ». `translit.spec.ts` : `.getByRole("link", { name: "Se connecter" }).first()`. Le visiteur de `VisitorHome` garde provisoirement son lien (remplacé en Task 5) : pour `home.spec.ts`, la portée suffit.

- [ ] **Step 11:** `pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e` → PASS. Vérifier dans le navigateur, en membre et en visiteur, à 375 et 1280 px : aucun saut d'en-tête, barre compacte de chanson sous l'en-tête, toast au bon endroit.
- [ ] **Step 12:** `git add -A && git commit -m "feat(coque): en-tête et pied de page du visiteur"`

### Task 4: Captures de présentation

**Files:**
- Create: `scripts/screenshots-landing.ts`, `src/components/landing/screens.ts`, `public/landing/*.png`
- Modify: `scripts/scene/support.ts` (export `assertLocalReview`), `package.json` (script `screenshots:landing`), README
- Test: `tests/unit/landing/screens.test.ts`

**Interfaces:**
- Produces: `SCREENS: Record<ScreenName, { width: number; height: number }>` où `ScreenName = "lecteur" | "accueil-android" | "recherche" | "lecteur-latin" | "playlist" | "accueil-pc"` (tailles CSS) ; `DENSITY = 2` ; `screenSrc(name: ScreenName, locale: string): string` → `/landing/<name>-<fr|ar>.png` ; `shareSrc(locale: string): string` → `/landing/partage-<fr|ar>.png` (1200 × 630).

- [ ] **Step 1: Test.**

```ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DENSITY, SCREENS, screenSrc, shareSrc, type ScreenName } from "@/components/landing/screens";

/** Largeur et hauteur d'un PNG : octets 16 à 23, après la signature et l'en-tête IHDR. */
function size(src: string): [number, number] {
  const png = readFileSync(join(process.cwd(), "public", src));
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

describe("captures de la page de présentation", () => {
  for (const locale of ["fr", "ar"]) {
    for (const name of Object.keys(SCREENS) as ScreenName[]) {
      it(`${name} ${locale} a les dimensions attendues`, () => {
        const { width, height } = SCREENS[name];
        expect(size(screenSrc(name, locale))).toEqual([width * DENSITY, height * DENSITY]);
      });
    }
    it(`partage ${locale} mesure 1200 × 630`, () => {
      expect(size(shareSrc(locale))).toEqual([1200, 630]);
    });
  }
});
```

- [ ] **Step 2:** `pnpm exec vitest run --project unit tests/unit/landing` → FAIL (module absent).

- [ ] **Step 3: Tailles.**

```ts
// src/components/landing/screens.ts
/** Écrans photographiés par scripts/screenshots-landing.ts, en pixels CSS ; images en densité double. */
export const SCREENS = {
  lecteur: { width: 390, height: 844 },
  "accueil-android": { width: 412, height: 915 },
  recherche: { width: 412, height: 915 },
  "lecteur-latin": { width: 390, height: 844 },
  playlist: { width: 820, height: 1180 },
  "accueil-pc": { width: 1440, height: 900 },
} as const;
export type ScreenName = keyof typeof SCREENS;
export const DENSITY = 2;
const suffix = (locale: string) => (locale === "ar" ? "ar" : "fr");
export const screenSrc = (name: ScreenName, locale: string) => `/landing/${name}-${suffix(locale)}.png`;
export const shareSrc = (locale: string) => `/landing/partage-${suffix(locale)}.png`;
```

- [ ] **Step 4: Garde locale**, dans `scripts/scene/support.ts` :

```ts
/** Refuse une base ou un serveur hors du poste : les images publiées ne montrent que la démonstration. */
export function assertLocalReview(): void {
  if (!isLocalDatabaseUrl(process.env.DATABASE_URL ?? "")) throw new Error("DATABASE_URL doit viser une base locale.");
  if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("SCENE_BASE_URL doit viser localhost.");
}
```

- [ ] **Step 5: Script.**

```ts
// scripts/screenshots-landing.ts — images de la page de présentation (préparation : voir screenshots-scene.ts).
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { DENSITY, SCREENS, screenSrc, shareSrc, type ScreenName } from "@/components/landing/screens";
import fr from "../messages/fr.json";
import ar from "../messages/ar.json";
import { assertLocalReview, BASE, dateFeaturedSession, demoEmails, signIn, type SessionState } from "./scene/support";

const PUBLIC = join(process.cwd(), "public");
const LOCALES = ["fr", "ar"] as const;
type Locale = (typeof LOCALES)[number];
type Shot = { mode: "light" | "dark"; path: (playlist: string) => string; latin?: boolean };

const SHOTS: Record<ScreenName, Shot> = {
  lecteur: { mode: "dark", path: (id) => `/lecture/${id}/2` },
  "accueil-android": { mode: "light", path: () => "/" },
  recherche: { mode: "light", path: () => `/recherche?q=${encodeURIComponent("يا ليل")}` },
  // 7e chanson : Chebbi, domaine public, translittération relue.
  "lecteur-latin": { mode: "dark", path: (id) => `/lecture/${id}/7`, latin: true },
  playlist: { mode: "light", path: (id) => `/playlists/${id}` },
  "accueil-pc": { mode: "dark", path: () => "/" },
};

async function contextFor(browser: Browser, state: SessionState, name: ScreenName, locale: Locale): Promise<BrowserContext> {
  const { mode, latin } = SHOTS[name];
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: SCREENS[name],
    deviceScaleFactor: DENSITY,
    reducedMotion: "reduce",
    colorScheme: mode,
    storageState: state,
  });
  await context.addCookies([
    { name: "locale", value: locale, url: BASE },
    { name: "ghnaya-apparence", value: `soleil.${mode}`, url: BASE },
  ]);
  await context.addInitScript(
    ([prefs]) => {
      localStorage.setItem("ghnaya.reader.wakeHintDismissed", "1");
      localStorage.setItem("ghnaya.reader.prefs", prefs);
    },
    [JSON.stringify({ size: 3, theme: "dark", mode: latin ? "both" : "ar" })],
  );
  return context;
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForTimeout(300);
}

async function main(): Promise<void> {
  assertLocalReview();
  mkdirSync(join(PUBLIC, "landing"), { recursive: true });
  await dateFeaturedSession();
  const browser = await chromium.launch();
  const state = await signIn(browser, demoEmails().membre);

  const probe = await contextFor(browser, state, "accueil-android", "fr");
  const home = await probe.newPage();
  await home.goto("/");
  const href = await home.getByRole("link", { name: "Chanter" }).first().getAttribute("href");
  const playlist = href?.match(/^\/lecture\/([^/]+)\//)?.[1];
  await probe.close();
  if (!playlist) throw new Error("Playlist de la séance introuvable : lancez pnpm seed:demo.");

  for (const locale of LOCALES) {
    for (const name of Object.keys(SHOTS) as ScreenName[]) {
      const context = await contextFor(browser, state, name, locale);
      const page = await context.newPage();
      const response = await page.goto(SHOTS[name].path(playlist));
      if (!response?.ok()) throw new Error(`${name} ${locale} : statut ${response?.status()}`);
      if (name.startsWith("lecteur")) await page.getByTestId("lyrics").first().waitFor();
      if (name === "lecteur-latin") await page.locator('[lang="ar-Latn"]').first().waitFor();
      await settle(page);
      if (name === "recherche" && (await page.locator('main a[href^="/chanson/"]').count()) < 3) {
        throw new Error("La recherche montre moins de 3 résultats : l'image ne convaincrait pas.");
      }
      await page.screenshot({ path: join(PUBLIC, screenSrc(name, locale)) });
      await context.close();
    }
    await shareImage(browser, locale);
  }
  await browser.close();
}

/** Aperçu de partage (1200 × 630) : la promesse et le lecteur, avec les polices déjà chargées par l'app. */
async function shareImage(browser: Browser, locale: Locale): Promise<void> {
  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1200, height: 630 } });
  await context.addCookies([
    { name: "locale", value: locale, url: BASE },
    { name: "ghnaya-apparence", value: "soleil.dark", url: BASE },
  ]);
  const page = await context.newPage();
  await page.goto("/");
  await settle(page);
  const title = (locale === "ar" ? ar : fr).home.visitorTitle;
  const image = `data:image/png;base64,${readFileSync(join(PUBLIC, screenSrc("lecteur", locale))).toString("base64")}`;
  await page.evaluate(
    ({ title, image }) => {
      const box = document.createElement("div");
      box.style.cssText =
        "position:fixed;inset:0;z-index:99999;display:flex;align-items:center;gap:60px;padding:0 80px;overflow:hidden;color:#F4F1EA;" +
        "background:radial-gradient(90% 70% at 100% 0%,#FF6B4A55,transparent 70%),#0E0D12;font-family:var(--font-family-body)";
      const text = document.createElement("div");
      text.style.cssText = "flex:1;font-size:64px;font-weight:700;line-height:1.35";
      const word = document.createElement("div");
      word.textContent = "غناية";
      word.style.cssText =
        "font-family:var(--font-family-graphic);font-size:120px;background:var(--gradient-text);background-clip:text;color:transparent;width:max-content";
      text.append(word, title);
      const img = document.createElement("img");
      img.src = image;
      img.style.cssText = "width:290px;align-self:flex-start;margin-top:70px;border:10px solid #2b2930;border-radius:44px";
      box.append(text, img);
      document.body.append(box);
    },
    { title, image },
  );
  await settle(page);
  await page.screenshot({ path: join(PUBLIC, shareSrc(locale)) });
  await context.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
```

`package.json` : `"screenshots:landing": "tsx scripts/screenshots-landing.ts"`. README, section Design : une ligne sur la commande et son moment (après un changement visible de l'app).

- [ ] **Step 6: Lancer.** Créer une base dédiée (`createdb -p 5433 ghanni_landing`, propriétaire `ghanni`), puis suivre l'en-tête de `screenshots-scene.ts` avec `DATABASE_URL=postgres://ghanni:ghanni@localhost:5433/ghanni_landing` : migrer, `pnpm seed:demo`, build, `pnpm start -p 3000`, puis `pnpm screenshots:landing`.

- [ ] **Step 7:** Ouvrir les 14 images. Vérifier : aucune vraie adresse e-mail, aucune chanson retirée, aucune parole hors de `src/mocks/catalog.ts` ni de Chebbi, langue correcte, aucune zone vide gênante. Si l'iPad montre une note trop longue ou l'accueil une tuile « 0 chanson », corriger `scripts/demo/demoData.ts` sans changer les noms ni l'ordre utilisés par les tests e2e.
- [ ] **Step 8:** `pnpm test` → PASS. `du -sh public/landing` : 6 Mo au plus.
- [ ] **Step 9:** `git add -A && git commit -m "feat(accueil): captures de la page de présentation"`

### Task 5: Page de présentation

**Files:**
- Create: `src/components/landing/DeviceFrame.tsx`, `DeviceScene.tsx`, `FeatureSection.tsx`, `LandingHome.tsx`
- Modify: `src/app/page.tsx`, messages
- Delete: `src/components/home/VisitorHome.tsx`
- Test: `tests/e2e/home.spec.ts`

**Interfaces:**
- Consumes: `SCREENS`, `screenSrc`, `ScreenName`, `PageMain width="wide"`, `signInHref(…, { isNew })`, `searchHref({ q })`.
- Produces: `LandingHome({ accountDeleted }: { accountDeleted: boolean })`.

- [ ] **Step 1: E2E.** Remplacer le test visiteur de `home.spec.ts` :

```ts
test("un visiteur découvre le projet, en français, et peut créer un compte", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Les paroles pour chanter ensemble" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Écrivez-la comme vous la dites",
    "De grandes lettres, rien autour",
    "Vos playlists, et celles de votre club",
    "iPhone, Android, iPad, PC",
    "Né pour les clubs de chant",
  ]);
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Créer un compte" })).toHaveCount(2);
  await expect(main.getByRole("link", { name: "Créer un compte" }).first()).toBeInViewport();
  await expect(main.getByRole("link", { name: "Créer un compte" }).first()).toHaveAttribute("href", "/connexion?retour=/&nouveau=1");
  await main.getByRole("link", { name: "sidi mansour" }).click();
  await expect(page).toHaveURL(/\/recherche\?q=sidi(\+|%20)mansour/);
});

test("toutes les images de la présentation se chargent", async ({ page }) => {
  await page.goto("/");
  const images = page.locator("main img");
  await expect(images).toHaveCount(9);
  for (const img of await images.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
  await expect(page.getByRole("img", { name: /PC, un iPad, un iPhone et un téléphone Android/ })).toBeVisible();
});

test("la présentation en arabe est en miroir et montre des captures arabes", async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: "locale", value: "ar", url: baseURL! }]);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1, name: "الكلمات لنغنّي معًا" })).toBeVisible();
  await expect(page.locator("main img").first()).toHaveAttribute("src", /lecteur-ar\.png/);
});

test("la présentation ne défile jamais horizontalement", async ({ page }) => {
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    expect(await page.locator("#contenu").evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  }
});
```

- [ ] **Step 2:** `pnpm exec playwright test home.spec.ts` → FAIL.

- [ ] **Step 3: Composants.**

```tsx
// DeviceFrame.tsx
import Image from "next/image";
import { SCREENS, screenSrc, type ScreenName } from "./screens";

export type Device = "iphone" | "android" | "ipad" | "pc";

/** Cadres dessinés en CSS, sans marque. Rayons et bords en % ou en em du conteneur : ils suivent la taille affichée. */
const FRAME: Record<Device, string> = {
  iphone: "rounded-[2rem] border-[5px] border-[#2b2930]",
  android: "rounded-[1.4rem] border-4 border-[#55515e]",
  ipad: "rounded-[1.3rem] border-8 border-[#2b2930]",
  pc: "rounded-t-xl border-[6px] border-b-0 border-[#2b2930]",
};

export function DeviceFrame({
  device, screen, locale, alt, sizes, preload = false, className = "",
}: {
  device: Device; screen: ScreenName; locale: string; alt: string; sizes: string; preload?: boolean; className?: string;
}) {
  const { width, height } = SCREENS[screen];
  return (
    <div className={className}>
      <div className={`overflow-hidden bg-[#0e0d12] shadow-lg ${FRAME[device]}`}>
        <Image src={screenSrc(screen, locale)} width={width} height={height} alt={alt} sizes={sizes} preload={preload} className="block h-auto w-full" />
      </div>
      {device === "pc" ? <div aria-hidden="true" className="-mx-[5%] h-2.5 rounded-b-xl bg-[#55515e]" /> : null}
    </div>
  );
}
```

```tsx
// DeviceScene.tsx
import { DeviceFrame } from "./DeviceFrame";

/** Les quatre appareils : une seule image pour les lecteurs d'écran. En dessous de 768 px, le PC est au-dessus des autres. */
export function DeviceScene({ locale, label }: { locale: string; label: string }) {
  return (
    <div role="img" aria-label={label} className="relative mx-auto mt-8 max-w-4xl px-[5%] md:px-0 md:pb-8">
      <DeviceFrame device="pc" screen="accueil-pc" locale={locale} alt="" sizes="(min-width: 768px) 560px, 80vw" className="mx-auto w-full md:w-[62%]" />
      <div className="mt-4 flex items-end justify-center gap-3 md:contents">
        <DeviceFrame device="ipad" screen="playlist" locale={locale} alt="" sizes="(min-width: 768px) 210px, 40vw" className="w-[42%] md:absolute md:start-0 md:bottom-0 md:w-[23%]" />
        <DeviceFrame device="iphone" screen="lecteur" locale={locale} alt="" sizes="(min-width: 768px) 120px, 25vw" className="w-[25%] md:absolute md:end-[13%] md:bottom-0 md:w-[14%]" />
        <DeviceFrame device="android" screen="recherche" locale={locale} alt="" sizes="(min-width: 768px) 110px, 25vw" className="w-[25%] md:absolute md:end-0 md:bottom-0 md:w-[12%]" />
      </div>
    </div>
  );
}
```

```tsx
// FeatureSection.tsx
import type { ReactNode } from "react";

/** Texte et appareil côte à côte à partir de 768 px ; `flip` alterne les côtés (miroir automatique en arabe). */
export function FeatureSection({ id, title, body, device, flip = false, children }: {
  id: string; title: string; body: string; device: ReactNode; flip?: boolean; children?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-16 grid items-center gap-8 md:mt-24 md:grid-cols-2 md:gap-12">
      <div className={flip ? "md:order-last" : undefined}>
        <h2 id={id} className="text-2xl font-bold text-balance md:text-3xl">{title}</h2>
        <p className="mt-3 text-md leading-relaxed text-ink-2 text-pretty">{body}</p>
        {children}
      </div>
      <div className="flex justify-center">{device}</div>
    </section>
  );
}
```

```tsx
// LandingHome.tsx
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageMain } from "@/components/shell/PageMain";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui/styles";
import { signInHref } from "@/lib/auth/returnPath";
import { searchHref } from "@/lib/search/searchParams";
import { DeviceFrame } from "./DeviceFrame";
import { DeviceScene } from "./DeviceScene";
import { FeatureSection } from "./FeatureSection";

const EXAMPLES = [
  { q: "sidi mansour", lang: undefined, dir: "ltr" },
  { q: "3la nar", lang: undefined, dir: "ltr" },
  { q: "سيدي منصور", lang: "ar", dir: "rtl" },
] as const;

/** Accueil du visiteur : présentation du projet en six sections (spec 2026-12-03, § 5). */
export async function LandingHome({ accountDeleted }: { accountDeleted: boolean }) {
  const [t, home, tMe, visitor, locale] = await Promise.all([
    getTranslations("landing"), getTranslations("home"), getTranslations("me"), getTranslations("visitor"), getLocale(),
  ]);
  const signUp = (
    <Link href={signInHref("/", "start", { isNew: true })} className={BUTTON_PRIMARY}>{visitor("signUp")}</Link>
  );

  return (
    <PageMain width="wide">
      {accountDeleted ? (
        <p role="status" className="mb-6 rounded-lg bg-success-soft px-4 py-3 text-success">{tMe("accountDeleted")}</p>
      ) : null}

      <section className="grid items-center gap-8 md:grid-cols-2 md:gap-12 md:pt-6">
        <div>
          <span aria-hidden="true" className="block w-fit font-graphic text-6xl leading-[1.3] text-gradient md:text-7xl">غناية</span>
          <h1 className="mt-2 text-3xl font-bold text-balance md:text-4xl">{home("visitorTitle")}</h1>
          <p className="mt-3 text-md leading-relaxed text-ink-2 text-pretty">{home("meaning")} {t("heroBody")}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {signUp}
            <Link href="/recherche" className={BUTTON_SECONDARY}>{t("search")}</Link>
          </div>
        </div>
        <div className="flex items-end justify-center">
          <DeviceFrame device="iphone" screen="lecteur" locale={locale} alt={t("alt.reader")} sizes="(min-width: 768px) 230px, 46vw" preload className="relative z-10 w-[48%] max-w-58" />
          <DeviceFrame device="android" screen="accueil-android" locale={locale} alt={t("alt.home")} sizes="(min-width: 768px) 220px, 44vw" preload className="-ms-6 w-[46%] max-w-55" />
        </div>
      </section>

      <FeatureSection id="trouver" title={t("find.title")} body={t("find.body")}
        device={<DeviceFrame device="android" screen="recherche" locale={locale} alt={t("alt.search")} sizes="240px" className="w-60 max-w-full" />}>
        <ul className="mt-4 flex flex-wrap gap-2">
          {EXAMPLES.map(({ q, lang, dir }) => (
            <li key={q}>
              <Link href={searchHref({ q })} lang={lang} dir={dir} className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-4 hover:bg-well">{q}</Link>
            </li>
          ))}
        </ul>
      </FeatureSection>

      <FeatureSection id="chanter" flip title={t("sing.title")} body={t("sing.body")}
        device={<DeviceFrame device="iphone" screen="lecteur-latin" locale={locale} alt={t("alt.latin")} sizes="240px" className="w-60 max-w-full" />} />

      <FeatureSection id="se-retrouver" title={t("gather.title")} body={t("gather.body")}
        device={<DeviceFrame device="ipad" screen="playlist" locale={locale} alt={t("alt.playlist")} sizes="(min-width: 768px) 380px, 90vw" className="w-95 max-w-full" />} />

      <section aria-labelledby="ecrans" className="mt-16 text-center md:mt-24">
        <h2 id="ecrans" className="text-2xl font-bold md:text-3xl">{t("devices.title")}</h2>
        <p className="mt-2 text-md text-ink-2">{t("devices.body")}</p>
        <DeviceScene locale={locale} label={t("alt.scene")} />
      </section>

      <section aria-labelledby="projet" className="mx-auto mt-16 max-w-content text-center md:mt-24">
        <h2 id="projet" className="text-2xl font-bold text-balance md:text-3xl">{t("project.title")}</h2>
        <p className="mt-3 text-md leading-relaxed text-ink-2 text-pretty">{t("project.body")}</p>
        <div className="mt-5">{signUp}</div>
        <p className="mt-4 text-sm text-ink-2">{t("project.invite")}</p>
      </section>
    </PageMain>
  );
}
```

Dans `page.tsx`, `VisitorHome` → `LandingHome`. Supprimer `VisitorHome.tsx` et les clés `home.visitorSearch`, `home.promise1` à `home.promise3` (garder `visitorTitle` et `meaning`). Les 9 images : 2 (haut) + 3 (sections) + 4 (scène).

- [ ] **Step 4: Textes**, nouvel espace `landing` :

| Clé | fr | ar |
|---|---|---|
| `heroBody` | Trouvez une chanson en arabe ou en arabizi, préparez vos playlists, chantez en plein écran. | اعثروا على أغنية بالعربية أو بالعربيزي، حضّروا قوائمكم، وغنّوا بملء الشاشة. |
| `search` | Chercher une chanson | ابحثوا عن أغنية |
| `find.title` | Écrivez-la comme vous la dites | اكتبوها كما تنطقونها |
| `find.body` | La recherche comprend l'arabe, l'arabizi et l'arabe sans voyelles. | يفهم البحث العربية والعربيزي، بالتشكيل أو من دونه. |
| `sing.title` | De grandes lettres, rien autour | كلمات كبيرة، ولا شيء حولها |
| `sing.body` | L'écran reste allumé, vous réglez la taille du texte, et vous pouvez afficher les paroles en lettres latines. | تبقى الشاشة مضاءة، وتضبطون حجم النص، ويمكنكم عرض الكلمات بالحروف اللاتينية. |
| `gather.title` | Vos playlists, et celles de votre club | قوائمكم وقوائم ناديكم |
| `gather.body` | Préparez votre liste. Si votre club utilise Ghnaya, sa séance vous attend : un toucher, et vous chantez. | حضّروا قائمتكم. وإن كان ناديكم يستعمل غناية، فجلسته في انتظاركم: لمسة واحدة وتغنّون. |
| `devices.title` | iPhone, Android, iPad, PC | آيفون، أندرويد، آيباد، حاسوب |
| `devices.body` | Dans le navigateur, rien à installer. | في المتصفّح، من دون تثبيت أي شيء. |
| `project.title` | Né pour les clubs de chant | وُلدت من أجل نوادي الغناء |
| `project.body` | Fini les photocopies et les captures d'écran perdues dans WhatsApp : Ghnaya réunit les paroles arabes et tunisiennes au même endroit, et chacun peut proposer une chanson manquante. | لا نسخ ورقية بعد اليوم، ولا صور ضائعة في واتساب: تجمع غناية كلمات الأغاني العربية والتونسية في مكان واحد، ويمكن لكلٍّ منكم أن يقترح أغنية ناقصة. |
| `project.invite` | Vous avez reçu un lien de club ? Ouvrez-le pour le rejoindre. | وصلكم رابط نادٍ؟ افتحوه للانضمام إليه. |
| `alt.reader` | iPhone : les paroles d'une chanson en plein écran | آيفون: كلمات أغنية بملء الشاشة |
| `alt.home` | Téléphone Android : l'accueil, avec la séance de ce soir | هاتف أندرويد: الصفحة الرئيسية وجلسة الليلة |
| `alt.search` | Téléphone Android : les résultats d'une recherche en arabe | هاتف أندرويد: نتائج بحث بالعربية |
| `alt.latin` | iPhone : les paroles en arabe, avec les lettres latines en dessous | آيفون: الكلمات بالعربية وتحتها الحروف اللاتينية |
| `alt.playlist` | iPad : la playlist d'une séance de club | آيباد: قائمة جلسة نادٍ |
| `alt.scene` | Ghnaya sur un PC, un iPad, un iPhone et un téléphone Android | غناية على حاسوب وآيباد وآيفون وهاتف أندرويد |

- [ ] **Step 5:** `pnpm lint && pnpm typecheck && pnpm test && pnpm exec playwright test home visitor` → PASS.
- [ ] **Step 6:** Vérifier dans le navigateur à 320, 390, 820 et 1440 px, en français et en arabe. Corriger les tailles qui ne respectent pas la maquette.
- [ ] **Step 7:** `git add -A && git commit -m "feat(accueil): page de présentation du visiteur"`

### Task 6: Partage, accessibilité, documentation

**Files:**
- Modify: `src/app/page.tsx`, `src/app/layout.tsx`, messages, `scripts/a11y-scene.ts`, `scripts/screenshots-scene.ts`, `.design/ghnaya/INFORMATION_ARCHITECTURE.md`, `README.md`
- Test: `tests/e2e/home.spec.ts`

- [ ] **Step 1: E2E.**

```ts
test("l'accueil visiteur a son aperçu de partage, un membre garde le titre du site", async ({ page, request }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Ghnaya · Paroles de chansons arabes et tunisiennes");
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(image).toMatch(/^http:\/\/localhost:3100\/landing\/partage-fr\.png$/);
  expect((await request.get(image!)).ok()).toBe(true);
  await signIn(page, "titre@example.com", "/");
  await expect(page).toHaveTitle("Ghnaya");
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
});
```

Vérifier d'abord la valeur de `app.name` et l'utiliser si ce n'est pas « Ghnaya ».

- [ ] **Step 2:** `pnpm exec playwright test home.spec.ts` → FAIL.

- [ ] **Step 3: Métadonnées.** Dans `layout.tsx` (`generateMetadata`) : `metadataBase: process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL) : undefined`. Dans `page.tsx` :

```tsx
export async function generateMetadata(): Promise<Metadata> {
  if (await getCurrentUser()) return {};
  const [t, locale] = await Promise.all([getTranslations("landing"), getLocale()]);
  const title = t("metaTitle");
  const description = t("heroBody");
  const images = [{ url: shareSrc(locale), width: 1200, height: 630, alt: t("alt.reader") }];
  return {
    title: { absolute: title },
    description,
    openGraph: { type: "website", siteName: "Ghnaya", url: "/", title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
```

Textes : `landing.metaTitle` = « Ghnaya · Paroles de chansons arabes et tunisiennes » / « غناية · كلمات الأغاني العربية والتونسية ».

- [ ] **Step 4: Audits.** Dans `screenshots-scene.ts`, l'écran `accueil-visiteur` existe ; ajouter les largeurs `{ width: 320, height: 700 }` et `{ width: 820, height: 1180 }` pour cet écran seulement (`screen.name === "accueil-visiteur" ? [...WIDTHS, …] : WIDTHS`), et remplacer « 16 captures » par le compte réel. Dans `a11y-scene.ts`, ajouter un contexte sans `storageState` qui fait `page.goto("/")`, `tabWalk(page, "Accueil visiteur", 8)`, puis le contrôle à 200 % existant sur `/` en français et en arabe. Lancer les deux scripts : aucun problème.

- [ ] **Step 5: LCP.** Build de production, `pnpm dlx lighthouse http://localhost:3000 --only-categories=performance,accessibility --form-factor=mobile --quiet --chrome-flags=--headless` → LCP < 2,5 s, accessibilité ≥ 95. Sinon, réduire `sizes` ou ne précharger que l'iPhone.

- [ ] **Step 6: Documentation.** `INFORMATION_ARCHITECTURE.md` : 🔓 retiré de `/chanson/[id]/lecture`, barre d'onglets réservée aux comptes, en-tête et pied du visiteur, « Moi » sans vue visiteur. README : lien vers la spec et ce plan.

- [ ] **Step 7:** `pnpm lint && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:e2e` → PASS.
- [ ] **Step 8:** `git add -A && git commit -m "feat(accueil): aperçu de partage, audits et documentation"`
- [ ] **Step 9:** Faire relire les textes arabes et la phrase « Né pour les clubs de chant » par le responsable du projet avant la fusion.

### Task 7: Direction « Affiche de concert » (D3)

Ajoutée le 2026-12-04 après essai. Requirements : spec § 10 (binding), maquette `.superpowers/brainstorm/60153-1796330979/content/d3-detail.html` (sections 1 et 2, et option A du mode sombre).

**Files:**
- Modify: `src/components/landing/LandingHome.tsx`, `FeatureSection.tsx`, `DeviceScene.tsx`, `DeviceFrame.tsx` si besoin ; `src/components/shell/VisitorHeader.tsx`, `VisitorFooter.tsx` ; `src/app/page.tsx` (viewport) ; `src/app/globals.css` ; `scripts/screenshots-landing.ts` (image de partage) ; `public/landing/partage-*.png` ; tests
- Create: `src/components/landing/poster.ts` (couleurs de l'affiche, une seule source) si utile
- Test: `tests/e2e/home.spec.ts`, `tests/e2e/visitor.spec.ts`, un test unitaire de contraste des couleurs de l'affiche (réutiliser `tests/unit/a11y/support`)

**Interfaces:**
- Consumes: `LandingHome({ accountDeleted })`, `PageMain width="wide"`, `DeviceFrame`, `DeviceScene`, `screens.ts`, textes `landing.*` inchangés.
- Produces: rien pour d'autres tâches.

- [ ] **Step 1: Tests d'abord.** E2E : sur `/`, mêmes couleurs calculées (fond de `main`, fond de l'en-tête, couleur du `h1`) pour `soleil.light`, `soleil.dark`, `sidi_bou_said.light`, `sidi_bou_said.dark` (cookie `ghnaya-apparence`) et égales à `#FAF1DE` / `#17151C` ; `meta[name=theme-color]` vaut `#FAF1DE` sur `/` pour un visiteur ; aucun lien « Apparence » dans le pied de page de `/`, présent dans celui de `/recherche` ; `h1` en capitales calculées (`text-transform: uppercase`) en français, sans capitales en arabe. Unitaire : chaque couple de couleurs de l'affiche ≥ 4,5:1. Les tests de structure, d'images, de débordement (fr, ar, 320 à 1440 px, 200 %) et de lien « Créer un compte » visible restent verts.
- [ ] **Step 2:** les lancer : FAIL.
- [ ] **Step 3: Réaliser l'affiche** selon le § 10 et la maquette : papier, encre, rouge, soleil ; section 1 avec « غناية » géant en Reem Kufi rouge, promesse, deux boutons, deux téléphones devant un soleil sans chevauchement du titre ; bandes 2 à 4 (rouge, encre, soleil) avec mot arabe décoratif, titre, texte, appareil devant un cercle coupé par le bas, exemples cliquables en section 2 ; section 5 papier avec la scène ; section 6 bande rouge, bouton soleil, invitation. Bandes sur toute la largeur de la zone défilante, contenu limité à 1 024 px. En-tête et pied de page de l'accueil aux couleurs de l'affiche ; les autres pages inchangées. Les couleurs ne dépendent ni de `data-theme` ni de `data-ambiance` sur l'accueil. Viewport de la page : `themeColor` papier pour un visiteur (`generateViewport`), inchangé pour un membre.
- [ ] **Step 4: Image de partage** aux couleurs de l'affiche (papier, « غناية » rouge, promesse encre, iPhone devant un soleil), en fr et ar, 1200 × 630, via `scripts/screenshots-landing.ts` (base `ghanni_landing`, port 3200) ; ne régénérer que `partage-*.png`.
- [ ] **Step 5: Vérification visuelle** : captures pleine longueur à 320, 390, 820, 1440 px, fr et ar, en clair et en sombre, regardées une à une et comparées à la maquette ; corriger jusqu'à ce qu'elles soient soignées.
- [ ] **Step 6:** lint, typecheck, unit, integration, e2e : PASS.
- [ ] **Step 7:** `git commit -m "feat(accueil): affiche de concert pour la page de présentation"`
