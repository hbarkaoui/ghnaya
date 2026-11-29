# Plan 6 — Refonte du design « Scène » — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objectif** : toute l'app passe à la direction « Scène », avec son nouveau logo « La ligne qu'on chante » : deux ambiances au choix (Coucher de soleil par défaut, Sidi Bou Saïd), pochettes en dégradé, Readex Pro et Reem Kufi en dégradé. L'accueil met en avant la séance du jour (avec une date facultative), la recherche répond pendant la frappe, la page chanson et le lecteur sont réhabillés.

**Architecture** :
- **Les couleurs ne vivent que dans `src/app/design-tokens.css`.** Les composants gardent les noms sémantiques de Tailwind (`bg-page`, `text-ink`, `bg-accent`…) définis dans `globals.css`. Changer d'ambiance revient à changer l'attribut `data-ambiance` sur `<html>`. Le mode (clair, sombre, système) reste porté par `data-theme`, absent en mode système.
- **Les préférences d'apparence** suivent le modèle de la langue (`src/app/actions/locale.ts`) : une action serveur écrit un cookie et le compte, et `src/app/layout.tsx` pose les attributs côté serveur, donc sans flash. La règle de lecture est dans un module pur, `src/lib/appearance/appearance.ts`.
- **Les pochettes** sont un dégradé choisi par hachage du nom (le hachage actuel de `cover.ts` est réutilisé) et la première lettre en Reem Kufi. Un seul composant, `Cover`, remplace `ClubCover` et le motif zellige.
- **La date de séance** est une colonne facultative `playlists.session_at`. Deux fonctions pures choisissent la séance mise en avant et formatent la date relative.
- Le lecteur garde tout son fonctionnement ; seuls ses tokens et trois éléments visuels changent.

**Stack** : celle des plans 1 à 5 (Next.js 16, React 19, Tailwind 4, next-intl, Drizzle, PostgreSQL 16, Better Auth, Vitest, Playwright). Aucune nouvelle dépendance : les polices viennent de `next/font/google`.

**Spec** : `docs/superpowers/specs/2026-11-29-refonte-design-scene-design.md`. Maquettes (non versionnées) : `.superpowers/brainstorm/64416-1795978199/content/`.

## Contraintes globales

- **Avant d'écrire du code Next.js, lire le guide concerné dans `node_modules/next/dist/docs/`** (cookies, layouts, actions serveur, `next/font`), comme l'exige `AGENTS.md`. Cette version de Next.js diffère de ce que vous connaissez.
- Contrastes WCAG 2.2 AA : texte ≥ 4,5:1, éléments graphiques et bords de champs ≥ 3:1, paroles ≥ 7:1. Le texte secondaire atteint aussi 7:1 sur la page (ligne latine des paroles de la fiche chanson).
- **En sombre, le texte des boutons d'action est foncé** (`#17151C` en B1, `#0A1024` en B2). Le blanc sur l'action n'est utilisé qu'en clair.
- Aucune couleur en dur dans un composant : uniquement les classes sémantiques de `globals.css` ou des `var(--…)` de `design-tokens.css`.
- Le logo et les icônes gardent les couleurs de Coucher de soleil dans les deux ambiances (spec § 3.6 et § 4.3).
- Une seule police web dans la pile de l'interface (`--font-family-body`) : la police de secours de `next/font` intercepterait sinon les lettres arabes.
- `letter-spacing: 0` en arabe. Cibles tactiles de 44 px minimum (48 px dans le lecteur). Respect de `prefers-reduced-motion`.
- Reem Kufi (`font-graphic`) seulement en grand (≥ 24 px) et décorative (`aria-hidden`), toujours doublée d'un texte lisible.
- Valeurs d'apparence partout identiques : ambiance `soleil` | `sidi_bou_said`, mode `system` | `light` | `dark`, cookie `ghnaya-apparence` au format `<ambiance>.<mode>`.
- Textes : vouvoiement en français, pluriel de politesse en arabe (« سجّلوا »), boutons qui commencent par un verbe, pas de point d'exclamation. Toute clé ajoutée à `messages/fr.json` l'est aussi à `messages/ar.json` (le test `tests/unit/i18n/messages.test.ts` le vérifie).
- Dans les maquettes et les tests, jamais de paroles protégées : vers de Chebbi (domaine public) ou lignes inventées.
- Messages de commit en français, préfixés comme l'historique (`feat(design): …`, `fix(…)`, `test(…)`), terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Commandes de vérification : `pnpm test`, `pnpm test:integration` (PostgreSQL sur le port 5433), `pnpm typecheck`, `pnpm lint`, `pnpm test:e2e`.

## Structure des fichiers

| Fichier | Rôle | Tâche |
|---|---|---|
| `src/app/design-tokens.css` | Toutes les couleurs, dégradés, rayons, tokens du lecteur, par ambiance et par mode | 1, 5 |
| `src/app/globals.css` | Correspondance Tailwind (`font-graphic`, `text-gradient`), rayons | 1, 2 |
| `src/app/fonts.ts` | Readex Pro et Reem Kufi 700 | 2 |
| `src/components/brand/logo-geometry.ts`, `src/components/brand/Logo.tsx` | Logo « La ligne qu'on chante » : géométrie partagée, signe et logo complet | 3 |
| `src/components/ui/cover.ts` (déplacé depuis `club/cover.ts`) | Hachage, initiale, choix du dégradé | 4 |
| `src/components/ui/Cover.tsx` | Pochette (tuile) et fond en dégradé (`CoverBackdrop`) | 4 |
| `src/lib/appearance/appearance.ts` | Types, lecture du cookie, règle de résolution, attributs HTML | 6 |
| `src/app/actions/appearance.ts` | Action serveur d'écriture | 7 |
| `src/app/moi/apparence/page.tsx`, `src/components/me/AppearanceOptions.tsx` | Écran Apparence | 7 |
| `src/lib/playlist/session.ts` | Séance mise en avant et date relative | 9 |
| `src/components/home/*` | Carte de séance, rails, accueil visiteur | 10 |
| `src/components/search/LiveSearchField.tsx`, `RecentSearches.tsx` | Recherche en direct, recherches récentes | 12 |
| `src/components/song/SongHero.tsx`, `StickySongBar.tsx`, `ShareButton.tsx` | Page chanson | 13 |
| `src/components/reader/ReaderProgress.tsx`, `UpNext.tsx` | Lecteur | 14 |

---

### Task 1 : Tokens de l'ambiance Coucher de soleil

Toute l'app passe aux couleurs B1, dans les deux modes. Le test de contrastes existant vérifie chaque couple.

**Files:**
- Modify: `src/app/design-tokens.css` (valeurs de couleur des blocs `:root, [data-theme="light"]`, `[data-theme="dark"]`, du bloc `@media (prefers-color-scheme: dark)`, de `[data-reader]` et `[data-reader][data-reader-theme="light"]` ; rayons ; nouveaux tokens de dégradé)
- Modify: `src/app/globals.css` (tokens de composant `--cover-ring`, utilitaire `text-gradient`)
- Modify: `src/app/layout.tsx` (`viewport.themeColor`)
- Modify: `tests/unit/a11y/tokenContrast.test.ts` (couples du bouton du lecteur et des dégradés)

**Interfaces:**
- Produces : les tokens `--gradient-hero`, `--gradient-text`, `--gradient-glow`, `--cover-1` à `--cover-5` (des `linear-gradient(...)`), `--reader-on-accent`, et l'utilitaire Tailwind `text-gradient`. Les tâches 4, 10, 13 et 14 les utilisent.

- [ ] **Step 1 : Ajouter au test les couples nouveaux, puis le lancer (il doit échouer)**

Dans `tests/unit/a11y/tokenContrast.test.ts`, ajouter à `READER_PAIRS` :

```ts
  ["--reader-on-accent", "--reader-accent", TEXT, "bouton « suivant » plein (bg-reader-accent)"],
```

Et à la fin du fichier :

```ts
describe("contrastes des tokens : texte blanc sur l'extrémité sombre des dégradés", () => {
  // La carte de séance et les en-têtes en pochette posent leur texte blanc dans le coin bas, côté sombre.
  it.each([
    ["#8A2BE2", "violet, B1"],
    ["#2A1B4D", "nuit, B1"],
  ])("blanc sur %s (%s) ≥ 4,5:1", (bg) => {
    expect(contrastRatio("#FFFFFF", bg)).toBeGreaterThanOrEqual(TEXT);
  });
});
```

Run: `pnpm test tests/unit/a11y`
Expected: FAIL, `Token absent : --reader-on-accent`.

- [ ] **Step 2 : Remplacer les valeurs de couleur de B1**

Dans `design-tokens.css`, mettre à jour l'en-tête de commentaire (philosophie « Scène », source : la spec du 29/11) et remplacer les valeurs suivantes. Les noms ne changent pas. Les `--brand-*` restent tels quels : seuls l'icône d'app et le logo actuel les utilisent.

| Token | `:root, [data-theme="light"]` (B1 clair) | `[data-theme="dark"]` **et** bloc `@media` (B1 sombre) |
|---|---|---|
| `--color-bg-primary` | `#FAF7F2` | `#0E0D12` |
| `--color-bg-secondary` | `#EFEAE3` | `#1A1920` |
| `--color-bg-tertiary` | `#E8E2D8` | `#221F2A` |
| `--color-bg-selected` | `#E0D8CB` | `#2C2836` |
| `--color-bg-inverse` | `#17151C` | `#F4F1EA` |
| `--color-text-primary` | `#17151C` | `#F4F1EA` |
| `--color-text-secondary` | `#48444F` | `#C2BECB` |
| `--color-text-tertiary` | `#5A5662` | `#A7A3B1` |
| `--color-text-inverse` | `#FAF7F2` | `#0E0D12` |
| `--color-text-link` | `#A8361B` | `#FF8A66` |
| `--color-border-primary` | `#857E70` | `#77727F` |
| `--color-border-secondary` | `#E4DED5` | `#2A2830` |
| `--color-border-focus` | `#A8361B` | `#FFB547` |
| `--color-accent-primary` | `#C93F22` | `#FF6B4A` |
| `--color-accent-primary-hover` | `#B13519` | `#FF8566` |
| `--color-accent-primary-active` | `#9A2D14` | `#F25E3E` |
| `--color-on-accent` | `#FFFFFF` | `#17151C` |
| `--color-accent-secondary` | `#C93F22` | `#FFB547` |
| `--color-status-success` / `-bg` | `#1A5E40` / `#DDF1E6` | `#6CD3A8` / `#13281F` |
| `--color-status-warning` / `-bg` | `#7A4F00` / `#FBEFD6` | `#FFC266` / `#33240F` |
| `--color-status-error` / `-bg` | `#A3221B` / `#FBE4E2` | `#FF9A8F` / `#3A1714` |
| `--color-status-info` / `-bg` | `#1A54A8` / `#E3ECFA` | `#9BB8FF` / `#18203D` |
| `--color-surface-overlay` | `rgba(23, 21, 28, 0.48)` | `rgba(0, 0, 0, 0.64)` |

Les ombres du sombre passent à `none` (`--shadow-sm`, `--shadow-md`, `--shadow-lg`). Celles du clair deviennent `0 1px 2px rgba(23, 21, 28, 0.06)`, `0 4px 16px rgba(23, 21, 28, 0.08)` et `0 12px 40px rgba(23, 21, 28, 0.12)`.

Supprimer les quatre couples `--cover-n-bg` / `--cover-n-fg` (remplacés à l'étape 3).

- [ ] **Step 3 : Ajouter les dégradés, les rayons et la typographie graphique**

Dans le bloc `:root, [data-theme="light"]`, après les couleurs :

```css
  /* ---------- Dégradés de l'ambiance (identiques en clair et en sombre) ---------- */
  --gradient-hero: radial-gradient(120% 90% at 100% 0%, #FFB547 0%, #FF6B4A 35%, #8A2BE2 75%, #2A1B4D 100%);
  --gradient-text: linear-gradient(100deg, #FFB547, #FF6B4A 45%, #8A2BE2);
  --gradient-glow: radial-gradient(90% 40% at 100% 0%, rgba(255, 107, 74, 0.22), transparent 70%);
  --cover-1: linear-gradient(135deg, #FF6B4A, #8A2BE2);
  --cover-2: linear-gradient(135deg, #FFB547, #C8452D);
  --cover-3: linear-gradient(135deg, #B57BFF, #5B2BB8);
  --cover-4: linear-gradient(135deg, #FF8A66, #6B2BD9);
  --cover-5: linear-gradient(135deg, #FFC266, #E0453A);
```

Remplacer les rayons :

```css
  --border-radius-sm: 8px;      /* petites cibles */
  --border-radius-md: 16px;     /* champs */
  --border-radius-lg: 20px;     /* cartes de liste */
  --border-radius-xl: 24px;     /* carte de séance, en-têtes en pochette */
  --border-radius-full: 9999px; /* boutons, pastilles */
```

Ajouter, à côté des autres familles :

```css
  /* Police graphique : Reem Kufi 700, en grand et décorative seulement (spec § 3.1). */
  --font-family-graphic: var(--font-reem-kufi, 'Reem Kufi'), sans-serif;
```

- [ ] **Step 4 : Mettre à jour les tokens du lecteur**

Bloc `[data-reader]` (sombre, B1) :

```css
  --reader-bg: #120F18;
  --reader-text: #F3EFE6;               /* 16,5:1 */
  --reader-text-secondary: #B9B5C4;
  --reader-translit: #CBC7D4;
  --reader-accent: #FF8A66;
  --reader-accent-text: #FF8A66;
  --reader-on-accent: #17151C;
  --reader-control-bg: #24202D;
  --reader-control-bg-pressed: #302A3B;
  --reader-control-text: #F3EFE6;
  --reader-divider: #2A2533;
  --reader-focus: #FFB547;
  --reader-glow: var(--gradient-glow);
```

Bloc `[data-reader][data-reader-theme="light"]` :

```css
  --reader-bg: #FAF7F2;
  --reader-text: #17151C;
  --reader-text-secondary: #48444F;
  --reader-translit: #48444F;
  --reader-accent: #C93F22;
  --reader-accent-text: #A8361B;
  --reader-on-accent: #FFFFFF;
  --reader-control-bg: #EFEAE3;
  --reader-control-bg-pressed: #E0D8CB;
  --reader-control-text: #17151C;
  --reader-divider: #E4DED5;
  --reader-focus: #A8361B;
  --reader-glow: none;
```

Dans `globals.css`, ajouter à `@theme inline` :

```css
  --color-reader-on-accent: var(--reader-on-accent);
  --font-graphic: var(--font-family-graphic);
  --radius-full: var(--border-radius-full);
```

Remplacer les valeurs de `--cover-ring` par `rgba(23, 21, 28, 0.08)` (clair) et `rgba(255, 255, 255, 0.10)` (sombre), et ajouter l'utilitaire :

```css
/* Texte en dégradé de l'ambiance (Reem Kufi, décoratif) : spec § 3.2. */
@utility text-gradient {
  background-image: var(--gradient-text);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
```

- [ ] **Step 5 : Couleur de la barre du navigateur**

Dans `src/app/layout.tsx`, `viewport.themeColor` devient `#FAF7F2` (clair) et `#0E0D12` (sombre).

- [ ] **Step 6 : Lancer les tests**

Run: `pnpm test tests/unit/a11y`
Expected: PASS. Si un couple échoue, corriger la valeur dans le tableau ci-dessus (ces valeurs ont été calculées pour passer) plutôt que d'assouplir le test.

- [ ] **Step 7 : Vérifier à l'œil et commiter**

Lancer `pnpm dev` (ou la configuration `dev` de `.claude/launch.json`), ouvrir `/`, `/recherche?q=sidi` et une chanson, en clair et en sombre : les couleurs ont changé, rien n'est illisible.

```bash
git add src/app/design-tokens.css src/app/globals.css src/app/layout.tsx tests/unit/a11y/tokenContrast.test.ts
git commit -m "feat(design): tokens de l'ambiance Coucher de soleil"
```

---

### Task 2 : Polices et formes des composants partagés

**Files:**
- Modify: `src/app/fonts.ts`
- Modify: `src/app/design-tokens.css` (`--font-family-body`, `--font-family-display`)
- Modify: `src/components/shell/TabBar.tsx` (onglet actif)
- Modify: `src/components/ui/styles.ts`, `src/components/ui/Badge.tsx`, `src/components/ui/Sheet.tsx`, `src/components/ui/Toast.tsx`, `src/components/search/SearchBar.tsx`, `src/components/form/*.tsx` (rayons)
- Test: `tests/unit/i18n/rtlIcons.test.ts` (inchangé, doit rester vert)

**Interfaces:**
- Produces : la variable CSS `--font-readex-pro`, la classe `font-graphic`.

- [ ] **Step 1 : Charger les polices**

Lire `node_modules/next/dist/docs/` sur `next/font` (polices variables et sous-ensembles). Puis, dans `src/app/fonts.ts`, remplacer `IBM_Plex_Sans_Arabic` par `Readex_Pro` et passer Reem Kufi en 700 :

```ts
import { IBM_Plex_Mono, IBM_Plex_Sans, Noto_Naskh_Arabic, Readex_Pro, Reem_Kufi } from "next/font/google";

// Police graphique : grandes lettres des pochettes, filigranes, titres décoratifs (spec § 3.1).
const reemKufi = Reem_Kufi({
  subsets: ["arabic", "latin"],
  weight: ["700"],
  variable: "--font-reem-kufi",
  display: "swap",
});

// Interface : Readex Pro seule, avec ses jeux arabe ET latin dans un même dessin. Une seule police web dans
// la pile : next/font ajoute après chaque police une police de secours basée sur Arial, qui intercepterait
// les lettres arabes d'une seconde police.
const readexPro = Readex_Pro({
  subsets: ["arabic", "latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-readex-pro",
  display: "swap",
});
```

Garder `plexSans`, `notoNaskh` et `plexMono` tels quels, et mettre à jour `fontVariables` :

```ts
export const fontVariables = [reemKufi, readexPro, plexSans, notoNaskh, plexMono]
  .map((font) => font.variable)
  .join(" ");
```

Dans `design-tokens.css` :

```css
  --font-family-body: var(--font-readex-pro, 'Readex Pro'), system-ui, sans-serif;
  /* Titres : même police que l'interface, en 700. Reem Kufi n'est plus une police de titre (voir --font-family-graphic). */
  --font-family-display: var(--font-family-body);
```

Et passer `--font-weight-semibold` en commentaire « titres de section », `--font-weight-bold: 700` en « titres de page, carte de séance ».

- [ ] **Step 2 : Onglet actif**

Dans `TabBar.tsx`, remplacer le losange de l'onglet actif par un point rond en couleur d'accent :

```tsx
<span aria-hidden="true" className={`block size-1.5 rounded-full ${active ? "bg-accent" : "bg-transparent"}`} />
```

et ajouter `md:bg-page/90 md:backdrop-blur` au bloc collé en haut. Mettre à jour le commentaire du composant (« point d'accent » au lieu de « losange safran »).

- [ ] **Step 3 : Arrondir les composants partagés**

Dans `src/components/ui/styles.ts` :

```ts
const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-semibold transition-colors duration-(--duration-fast) disabled:cursor-not-allowed disabled:opacity-60";

export const FIELD =
  "min-h-11 w-full rounded-md border border-line bg-card px-4 text-base text-ink placeholder:text-ink-3 aria-invalid:border-error";
```

Puis appliquer la même règle partout où un bouton ou une pastille est stylé à la main : `rounded-md` → `rounded-full` sur les boutons d'action et les pastilles (`Badge.tsx`, `EmptyState.tsx`, `PlaylistCard.tsx`, `SearchBar.tsx`, la page chanson, `LocaleSwitcher.tsx`, `DialectFilter.tsx`, `SubTabs.tsx`, `Pagination.tsx`) ; `rounded-lg` reste pour les cartes (il vaut maintenant 20 px). Dans `Sheet.tsx`, le haut de la feuille passe à `rounded-t-xl`. Dans `Toast.tsx`, `rounded-full`.

Pour repérer les occurrences :

Run: `grep -rn "rounded-md" src/components src/app | grep -v "rounded-md bg-well\|ring"`

- [ ] **Step 4 : Vérifier**

Run: `pnpm typecheck && pnpm lint && pnpm test`
Expected: PASS.

Ouvrir `/`, `/moi`, `/connexion`, `/clubs` en FR et en AR : Readex Pro partout (arabe compris : inspecter un texte arabe, `font-family` calculée = Readex Pro), boutons en pilule.

- [ ] **Step 5 : Commiter**

```bash
git add src/app/fonts.ts src/app/design-tokens.css src/components
git commit -m "feat(design): Readex Pro et formes arrondies"
```

---

### Task 3 : Logo « La ligne qu'on chante » et icônes

Le nouveau logo (spec § 3.6) remplace la « Bulle zellige » partout : en-têtes, grandes illustrations, favicon, icônes du manifeste, icône Apple et icône « maskable ». Les routes d'icônes ne changent pas : elles lisent toutes `brandIconSvg`, dont seule la géométrie change.

**Files:**
- Rewrite: `src/components/brand/logo-geometry.ts`
- Rewrite: `src/components/brand/Logo.tsx`
- Modify: `src/app/icon.tsx`, `src/components/brand/appleTouchIcon.tsx`, `src/app/icons/maskable/route.tsx` (échelles)
- Modify: `src/app/manifest.ts` (couleurs)
- Modify: `src/components/shell/RootHeaderBar.tsx`, `src/components/shell/TabBar.tsx` (`LogoLockup` → `Logo`)
- Modify: `src/app/page.tsx`, `src/app/global-error.tsx`, `src/app/connexion/page.tsx`, `src/components/reader/ReaderShell.tsx`, `src/components/reader/ReaderEmpty.tsx` (`LogoSymbol` → `LogoMark variant="tile"`)
- Test: `tests/unit/brand/logoGeometry.test.ts`

**Interfaces:**
- Produces :
  - `LOGO_LINES`, `SMALL_LOGO_LINES` (`readonly LogoLine[]`, avec `LogoLine = { y: number; w: number; h: number; sung: boolean }`), `SMALL_SIZE_THRESHOLD = 28`, `MUTED_OPACITY = 0.6`, `BRAND_GRADIENT`, `linesFor(size: number)`
  - `brandIconSvg({ size, scale, radius, simplified }): string` et `svgDataUri(svg: string): string` (mêmes signatures qu'aujourd'hui)
  - `<LogoMark size? variant? title? className? />`, `variant: "gradient" | "tile" | "mono"` (défaut `"gradient"`)
  - `<Logo size? />` : le signe, puis « ghnaya » en français ou « غناية » en arabe, décoratif

- [ ] **Step 1 : Écrire le test de la géométrie**

`tests/unit/brand/logoGeometry.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import { brandIconSvg, linesFor, LOGO_LINES, SMALL_LOGO_LINES } from "@/components/brand/logo-geometry";

/** Distance au centre (50, 50) du coin le plus éloigné d'une ligne, sur la grille de 100. */
const farthest = (lines: typeof LOGO_LINES) =>
  Math.max(...lines.map((l) => Math.hypot(l.w / 2, Math.max(Math.abs(l.y - 50), Math.abs(l.y + l.h - 50)))));

describe("géométrie du logo (spec § 3.6)", () => {
  it("cinq lignes en grand, trois en petit, une seule chantée, et c'est la plus longue", () => {
    for (const [lines, count] of [[LOGO_LINES, 5], [SMALL_LOGO_LINES, 3]] as const) {
      expect(lines).toHaveLength(count);
      const sung = lines.filter((l) => l.sung);
      expect(sung).toHaveLength(1);
      expect(sung[0].w).toBe(Math.max(...lines.map((l) => l.w)));
    }
  });

  it("passe à la version petite en dessous de 28 px", () => {
    expect(linesFor(27)).toBe(SMALL_LOGO_LINES);
    expect(linesFor(28)).toBe(LOGO_LINES);
  });

  it("reste dans la zone de sécurité de l'icône maskable (cercle de 80 %) à l'échelle 0,8", () => {
    expect(farthest(LOGO_LINES) * 0.8).toBeLessThanOrEqual(40);
  });
});

describe("brandIconSvg", () => {
  it("dessine la tuile au dégradé de marque et les lignes blanches", () => {
    const svg = brandIconSvg({ size: 512, scale: 1, radius: 112, simplified: false });
    expect(svg).toContain('rx="112"');
    expect(svg).toContain('stop-color="#FF6B4A"');
    expect(svg.match(/fill="#FFFFFF"/g)).toHaveLength(5);
  });

  it("dessine trois lignes en version simplifiée", () => {
    expect(brandIconSvg({ size: 32, scale: 1, radius: 7, simplified: true }).match(/fill="#FFFFFF"/g)).toHaveLength(3);
  });
});
```

Run: `pnpm test tests/unit/brand`
Expected: FAIL (`LOGO_LINES` n'existe pas).

- [ ] **Step 2 : Réécrire la géométrie**

`src/components/brand/logo-geometry.ts` (remplace tout le fichier ; `BRAND`, `STAR_POINTS`, `LYRIC_LINES` et `SMALL_LYRIC_LINES` disparaissent) :

```ts
/**
 * Géométrie du logo « La ligne qu'on chante » (spec § 3.6), sur une grille de 100 × 100 :
 * cinq lignes de paroles centrées qui dessinent une onde de voix, celle du milieu pleine (la ligne chantée).
 * Partagée par le composant React (navigateur) et par les icônes générées côté serveur (Satori).
 * Couleurs fixes : le logo garde le visage de Coucher de soleil dans les deux ambiances.
 */

export type LogoLine = { y: number; w: number; h: number; sung: boolean };

export const LOGO_LINES: readonly LogoLine[] = [
  { y: 22, w: 22, h: 8, sung: false },
  { y: 35, w: 46, h: 8, sung: false },
  { y: 48, w: 64, h: 8, sung: true },
  { y: 61, w: 40, h: 8, sung: false },
  { y: 74, w: 18, h: 8, sung: false },
];

/** En dessous de 28 px : trois lignes plus épaisses, pour rester nettes. */
export const SMALL_LOGO_LINES: readonly LogoLine[] = [
  { y: 26, w: 34, h: 12, sung: false },
  { y: 44, w: 66, h: 12, sung: true },
  { y: 62, w: 34, h: 12, sung: false },
];

export const SMALL_SIZE_THRESHOLD = 28;

/** Opacité des lignes qui ne sont pas chantées. */
export const MUTED_OPACITY = 0.6;

/** Dégradé de Coucher de soleil (le même que --gradient-hero de B1). */
export const BRAND_GRADIENT = [
  { offset: 0, color: "#FFB547" },
  { offset: 0.35, color: "#FF6B4A" },
  { offset: 0.75, color: "#8A2BE2" },
  { offset: 1, color: "#2A1B4D" },
] as const;

export const linesFor = (size: number): readonly LogoLine[] => (size < SMALL_SIZE_THRESHOLD ? SMALL_LOGO_LINES : LOGO_LINES);

const linesMarkup = (lines: readonly LogoLine[], fill: string): string =>
  lines
    .map(
      (l) =>
        `<rect x="${50 - l.w / 2}" y="${l.y}" width="${l.w}" height="${l.h}" rx="${l.h / 2}" fill="${fill}" opacity="${l.sung ? 1 : MUTED_OPACITY}"/>`,
    )
    .join("");

type IconOptions = {
  /** Côté de l'image en pixels. */
  size: number;
  /** Échelle du signe par rapport à la tuile (1 : la grille de 100 couvre la tuile). */
  scale: number;
  /** Rayon des coins de la tuile, en pixels (0 : carré plein, arrondi par le système). */
  radius: number;
  /** Version petite, à trois lignes. */
  simplified: boolean;
};

/** Icône d'app : tuile au dégradé de marque, signe blanc centré. */
export function brandIconSvg({ size, scale, radius, simplified }: IconOptions): string {
  const k = (size * scale) / 100;
  const offset = size / 2 - 50 * k;
  const stops = BRAND_GRADIENT.map((s) => `<stop offset="${s.offset}" stop-color="${s.color}"/>`).join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<defs><radialGradient id="g" cx="1" cy="0" r="1.35">${stops}</radialGradient></defs>` +
    `<rect width="${size}" height="${size}" rx="${radius}" fill="url(#g)"/>` +
    `<g transform="translate(${offset} ${offset}) scale(${k})">${linesMarkup(simplified ? SMALL_LOGO_LINES : LOGO_LINES, "#FFFFFF")}</g>` +
    `</svg>`
  );
}

export const svgDataUri = (svg: string): string => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
```

Run: `pnpm test tests/unit/brand`
Expected: PASS.

- [ ] **Step 3 : Échelles des icônes et manifeste**

- `src/app/icon.tsx` : `ICONS` devient `"32": { size: 32, scale: 1, radius: 7, simplified: true }`, `"192": { size: 192, scale: 1, radius: 42, simplified: false }`, `"512": { size: 512, scale: 1, radius: 112, simplified: false }`. Mettre à jour le commentaire (trois lignes en favicon).
- `src/components/brand/appleTouchIcon.tsx` : `scale: 0.9, radius: 0`.
- `src/app/icons/maskable/route.tsx` : `scale: 0.8` (le test de l'étape 1 garantit la zone de sécurité) ; commentaire mis à jour.
- `src/app/manifest.ts` : `background_color: "#FAF7F2"`, `theme_color: "#0E0D12"`.

Le dégradé radial est rendu par resvg (via `ImageResponse`) : vérifier à l'étape 6 qu'il apparaît bien dans les PNG.

- [ ] **Step 4 : Composants du logo**

`src/components/brand/Logo.tsx` (remplace tout le fichier) :

```tsx
import { BRAND_GRADIENT, linesFor, MUTED_OPACITY } from "./logo-geometry";

type MarkProps = {
  size?: number;
  /** gradient : lignes en dégradé (en-têtes) ; tile : tuile en dégradé, lignes blanches (illustrations) ; mono : currentColor. */
  variant?: "gradient" | "tile" | "mono";
  title?: string;
  className?: string;
};

/**
 * Signe « La ligne qu'on chante » (spec § 3.6). En dessous de 28 px, la version à trois lignes.
 * Identifiants de dégradé fixes : plusieurs logos sur une page partagent la même définition, identique.
 */
export function LogoMark({ size = 32, variant = "gradient", title, className }: MarkProps) {
  const lines = linesFor(size);
  const fill = variant === "mono" ? "currentColor" : variant === "tile" ? "#FFFFFF" : "url(#ghnaya-mark)";
  return (
    <svg
      viewBox={variant === "tile" ? "0 0 100 100" : "12 12 76 76"}
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        {/* Dégradé continu d'une ligne à l'autre (unités de la grille), sans l'extrémité nuit, invisible sur fond sombre. */}
        <linearGradient id="ghnaya-mark" gradientUnits="userSpaceOnUse" x1="18" y1="0" x2="82" y2="0">
          {BRAND_GRADIENT.slice(0, 3).map((s, i) => (
            <stop key={s.color} offset={i / 2} stopColor={s.color} />
          ))}
        </linearGradient>
        <radialGradient id="ghnaya-tile" cx="1" cy="0" r="1.35">
          {BRAND_GRADIENT.map((s) => (
            <stop key={s.color} offset={s.offset} stopColor={s.color} />
          ))}
        </radialGradient>
      </defs>
      {variant === "tile" ? <rect width="100" height="100" rx="22" fill="url(#ghnaya-tile)" /> : null}
      {lines.map((l) => (
        <rect key={l.y} x={50 - l.w / 2} y={l.y} width={l.w} height={l.h} rx={l.h / 2} fill={fill} opacity={l.sung ? 1 : MUTED_OPACITY} />
      ))}
    </svg>
  );
}

/**
 * Logo complet : le signe, puis le nom dans la langue de l'interface (spec § 3.6) : « ghnaya » en français,
 * « غناية » en arabe. Les deux noms sont dans le DOM ; le sens de <html> choisit lequel s'affiche, ce qui marche
 * aussi dans la page d'erreur globale (composant client, sans next-intl). Décoratif : le lien parent porte le nom.
 */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-2 text-ink">
      <LogoMark size={size} />
      <span lang="fr" dir="ltr" className="text-xl font-bold tracking-tight rtl:hidden">
        ghnaya
      </span>
      <span lang="ar" dir="rtl" className="font-graphic text-2xl leading-[1.3] ltr:hidden">
        غناية
      </span>
    </span>
  );
}
```

Les variantes `rtl:` et `ltr:` de Tailwind 4 suivent aussi un ancêtre `[dir]` : un `dir` posé sur le nom lui-même ne les trompe pas, car `<html dir>` est un ancêtre. Le vérifier à l'étape 6 dans les deux langues.

- [ ] **Step 5 : Remplacer les usages**

Run: `grep -rn "LogoSymbol\|LogoLockup\|BRAND\b\|STAR_POINTS\|LYRIC_LINES" src`

- `RootHeaderBar.tsx`, `TabBar.tsx` : `<LogoLockup />` → `<Logo />`.
- `src/app/page.tsx` (accueil visiteur, remplacé de toute façon à la tâche 10), `global-error.tsx` (56 px), `connexion/page.tsx` (64 px), `ReaderShell.tsx` (écran de fin, 72 px), `ReaderEmpty.tsx` (72 px) : `<LogoSymbol size={n} />` → `<LogoMark size={n} variant="tile" />`.
- Supprimer `--logo-outline` de `globals.css` (plus utilisé).

- [ ] **Step 6 : Vérifier**

Run: `pnpm typecheck && pnpm lint && pnpm test`
Expected: PASS.

Avec `pnpm dev` : ouvrir `/icon/32`, `/icon/512`, `/apple-icon`, `/apple-touch-icon.png` et `/icons/maskable` : tuile en dégradé (ambre en haut à droite, violet et nuit en bas à gauche), lignes blanches centrées, celle du milieu pleine. Ouvrir `/` en français puis en arabe (langue changée dans Moi) : « ghnaya » puis « غناية », le signe au début de la ligne. Puis `/connexion` : la tuile.

- [ ] **Step 7 : Commiter**

```bash
git add src tests/unit/brand
git commit -m "feat(logo): « La ligne qu'on chante », nom selon la langue, icônes régénérées"
```

---

### Task 4 : Pochettes en dégradé et états vides

**Files:**
- Move: `src/components/club/cover.ts` → `src/components/ui/cover.ts`
- Move: `tests/unit/clubCover.test.ts` → `tests/unit/cover.test.ts`
- Create: `src/components/ui/Cover.tsx`
- Delete: `src/components/club/ClubCover.tsx`
- Modify: `src/components/ui/EmptyState.tsx` (glyphe au lieu de `ZelligeMotif`)
- Modify : chaque fichier qui importe `ClubCover` ou `ZelligeMotif` (liste à l'étape 5)

**Interfaces:**
- Produces :
  - `coverStyle(name: string): { gradient: 1 | 2 | 3 | 4 | 5; initial: string }`
  - `coverInitial(name: string): string`
  - `hashName(name: string): number` (inchangé)
  - `<Cover name size? label? className? />`, avec `size: "xs" | "sm" | "md" | "lg"` (32, 40, 48, 96 px)
  - `<CoverBackdrop name className? children />` : un bloc dont le fond est le dégradé de la pochette
  - `EmptyState` reçoit une prop facultative `glyph?: string` (défaut `"غ"`)

- [ ] **Step 1 : Déplacer les fichiers**

```bash
git mv src/components/club/cover.ts src/components/ui/cover.ts
git mv tests/unit/clubCover.test.ts tests/unit/cover.test.ts
```

- [ ] **Step 2 : Réécrire le test**

`tests/unit/cover.test.ts` garde `NAMES`, le bloc `hashName` et le bloc `clubInitial`, avec l'import changé en `@/components/ui/cover`. Remplacer le bloc `clubCoverStyle` par :

```ts
describe("coverStyle", () => {
  it("est déterministe : le même nom donne toujours la même pochette", () => {
    for (const name of NAMES) expect(coverStyle(name)).toEqual(coverStyle(name));
  });

  it("varie sur 10 noms : au moins 3 dégradés différents", () => {
    expect(new Set(NAMES.map((n) => coverStyle(n).gradient)).size).toBeGreaterThanOrEqual(3);
  });

  it("ne produit que des dégradés de 1 à 5", () => {
    for (const name of NAMES) expect([1, 2, 3, 4, 5]).toContain(coverStyle(name).gradient);
  });
});

describe("coverInitial", () => {
  it("préfère la première lettre arabe significative", () => {
    expect(coverInitial("Les Jasmins · نادي الياسمين")).toBe("ي");
    expect(coverInitial("إرادة الحياة")).toBe("إ");
  });

  it("prend l'initiale latine quand le nom n'a pas d'arabe", () => {
    expect(coverInitial("Séance du jeudi")).toBe("S");
    expect(coverInitial("Les Jasmins")).toBe("J");
  });
});
```

et l'import : `import { clubInitial, coverInitial, coverStyle, hashName } from "@/components/ui/cover";`

Run: `pnpm test tests/unit/cover.test.ts`
Expected: FAIL, `coverStyle` et `coverInitial` n'existent pas.

- [ ] **Step 3 : Réécrire `cover.ts`**

Garder `normalize`, `hashName`, `GENERIC_WORDS`, `firstGrapheme` et `clubInitial`. Supprimer `CoverCombo`, `CoverMotif`, `CoverStyle`, `MOTIFS` et `clubCoverStyle`. Ajouter :

```ts
export type CoverGradient = 1 | 2 | 3 | 4 | 5;

export interface CoverStyle {
  /** Dégradé de l'ambiance : token --cover-n. */
  gradient: CoverGradient;
  initial: string;
}

const ARABIC = /\p{Script=Arabic}/u;

/** Initiale de la pochette : celle des mots arabes du nom s'il y en a (spec § 3.4), sinon celle du nom. */
export function coverInitial(name: string): string {
  const arabicWords = name.normalize("NFC").trim().split(/\s+/).filter((word) => ARABIC.test(word));
  return clubInitial(arabicWords.length > 0 ? arabicWords.join(" ") : name);
}

export function coverStyle(name: string): CoverStyle {
  return { gradient: ((hashName(name) % 5) + 1) as CoverGradient, initial: coverInitial(name) };
}
```

Mettre à jour le commentaire d'en-tête (« Pochette générée »).

Run: `pnpm test tests/unit/cover.test.ts`
Expected: PASS.

- [ ] **Step 4 : Créer `Cover.tsx`**

```tsx
import type { CSSProperties, ReactNode } from "react";
import { coverStyle } from "./cover";

type Size = "xs" | "sm" | "md" | "lg";

const SIZES: Record<Size, string> = {
  xs: "size-8 rounded-sm text-sm",
  sm: "size-10 rounded-[10px] text-lg",
  md: "size-12 rounded-xl text-xl",
  lg: "size-24 rounded-2xl text-3xl",
};

const background = (name: string): CSSProperties => ({ backgroundImage: `var(--cover-${coverStyle(name).gradient})` });

/**
 * Pochette générée (spec § 3.4) : dégradé de l'ambiance choisi par hachage du nom, première lettre en Reem Kufi.
 * Sans `label`, elle est décorative : le nom est toujours affiché à côté.
 */
export function Cover({ name, size = "md", label, className = "" }: { name: string; size?: Size; label?: string; className?: string }) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const };
  return (
    <span
      {...a11y}
      className={`inline-flex shrink-0 items-end overflow-hidden p-[0.25em] font-graphic leading-[1.2] text-white ring-1 ring-(color:--cover-ring) ring-inset ${SIZES[size]} ${className}`}
      style={background(name)}
    >
      <span dir="auto" aria-hidden="true">
        {coverStyle(name).initial}
      </span>
    </span>
  );
}

/** Fond en dégradé de la pochette, pour les en-têtes de club et de playlist. Le texte posé dessus est blanc. */
export function CoverBackdrop({ name, className = "", children }: { name: string; className?: string; children: ReactNode }) {
  return (
    <div className={`relative overflow-hidden text-white ${className}`} style={background(name)}>
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-4 end-3 font-graphic text-8xl leading-[1.3] opacity-25">
        {coverStyle(name).initial}
      </span>
      <div className="relative">{children}</div>
    </div>
  );
}
```

- [ ] **Step 5 : Remplacer `ClubCover` et `ZelligeMotif`**

Run: `grep -rln "ClubCover\|ZelligeMotif\|club/cover" src`

Pour chaque fichier listé :
- `<ClubCover name={x} size="sm" />` → `<Cover name={x} size="sm" />` ; `size="md"` → `size="md"` ; `size="lg"` (en-tête de club, `src/app/clubs/[slug]/layout.tsx`) → `<CoverBackdrop name={club.name} className="h-40 rounded-xl p-4">…titre du club…</CoverBackdrop>`, avec le nom du club en `text-2xl font-bold` en bas.
- `ZelligeMotif` (accueil visiteur, `SignInInvite.tsx`, `ReaderEmpty.tsx`, `global-error.tsx`, `connexion/page.tsx`) → `<span aria-hidden="true" className="font-graphic text-6xl leading-[1.3] text-gradient">غناية</span>`.
- `src/app/apercu/couvertures/page.tsx` (page d'aperçu de développement) : afficher les 10 noms de test en `Cover` des 4 tailles.

Puis supprimer `ClubCover.tsx` :

```bash
git rm src/components/club/ClubCover.tsx
```

- [ ] **Step 6 : Glyphe des états vides**

Dans `EmptyState.tsx`, supprimer `ZelligeMotif` et ajouter la prop `glyph` :

```tsx
export function EmptyState({
  title,
  body,
  action,
  secondary,
  glyph = "غ",
  titleAs: Title = "h2",
  titleId,
  children,
}: {
  title: string;
  body: string;
  action?: Action;
  secondary?: Action;
  /** Lettre ou mot en Reem Kufi, en dégradé (décoratif). */
  glyph?: string;
  titleAs?: "h1" | "h2";
  titleId?: string;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col items-center gap-3 rounded-xl bg-card px-6 py-8 text-center">
      <span aria-hidden="true" className="font-graphic text-6xl leading-[1.3] text-gradient">
        {glyph}
      </span>
      {/* … titre, texte, actions et children inchangés, boutons en rounded-full … */}
```

- [ ] **Step 7 : Vérifier et commiter**

Run: `pnpm typecheck && pnpm lint && pnpm test`
Expected: PASS. Ouvrir `/apercu/couvertures` et `/clubs` : pochettes en dégradé, lettre lisible.

```bash
git add -A src/components src/app tests/unit
git commit -m "feat(design): pochettes en dégradé et états vides en Reem Kufi"
```

---

### Task 5 : Tokens de l'ambiance Sidi Bou Saïd

**Files:**
- Modify: `src/app/design-tokens.css` (nouveaux blocs B2)
- Modify: `tests/unit/a11y/support/tokens.ts` (portées B2)
- Modify: `tests/unit/a11y/contrast.test.ts` (test de `readTokenScopes`)
- Modify: `tests/unit/a11y/tokenContrast.test.ts` (B2 vérifiée)

**Interfaces:**
- Consumes : les noms de tokens de la tâche 1.
- Produces : `readTokenScopes()` renvoie en plus `sbsLight`, `sbsDark`, `sbsSystemDark`, `sbsDarkOverrides`, `sbsReader`, `sbsReaderLight`.

- [ ] **Step 1 : Étendre le test du lecteur de tokens**

Dans `contrast.test.ts`, ajouter à la chaîne `css` du bloc `readTokenScopes` :

```css
[data-ambiance="sidi_bou_said"] {
  --a: #222222;
}
[data-ambiance="sidi_bou_said"][data-theme="dark"] {
  --a: #DDDDDD;
}
[data-ambiance="sidi_bou_said"] [data-reader] {
  --r: #333333;
}
[data-ambiance="sidi_bou_said"] [data-reader][data-reader-theme="light"] {
  --r: #F0F0F0;
}
```

ajouter, **dans** le bloc `@media (prefers-color-scheme: dark)` de cette chaîne, après la première règle :

```css
  :root[data-ambiance="sidi_bou_said"]:not([data-theme="light"]) {
    --a: #DDDDDD;
  }
```

et les attentes :

```ts
  it("lit l'ambiance Sidi Bou Saïd par-dessus Coucher de soleil", () => {
    expect(scopes.sbsLight["--a"]).toBe("#222222");
    expect(scopes.sbsLight["--b"]).toBe("#222222");
    expect(scopes.sbsDark["--a"]).toBe("#DDDDDD");
    expect(scopes.sbsSystemDark).toEqual(scopes.sbsDarkOverrides);
    expect(scopes.sbsReader["--f"]).toBe("#333333");
    expect(scopes.sbsReaderLight["--r"]).toBe("#F0F0F0");
  });
```

Run: `pnpm test tests/unit/a11y/contrast.test.ts`
Expected: FAIL (`sbsLight` indéfini).

- [ ] **Step 2 : Lire les portées B2**

Dans `tests/unit/a11y/support/tokens.ts`, ajouter les champs au type `TokenScopes` et, dans `readTokenScopes` :

```ts
  const SBS = '[data-ambiance="sidi_bou_said"]';
  const sbs = declarationsOf(css, SBS);
  const sbsDarkOverrides = declarationsOf(css, `${SBS}[data-theme="dark"]`);
  const sbsSystemDark = declarationsOf(media[1], `:root${SBS}:not([data-theme="light"])`);
  const sbsReader = declarationsOf(css, `${SBS} [data-reader]`);
  const sbsReaderLight = declarationsOf(css, `${SBS} [data-reader][data-reader-theme="light"]`);
```

et au `return` :

```ts
    // Ordre de la cascade : un sélecteur plus précis l'emporte ; à précision égale, le bloc le plus bas.
    sbsLight: resolve({ ...base, ...sbs }),
    sbsDark: resolve({ ...base, ...darkOverrides, ...sbs, ...sbsDarkOverrides }),
    sbsSystemDark,
    sbsDarkOverrides,
    sbsReader: resolve({ ...base, ...sbs, ...reader, ...sbsReader }),
    sbsReaderLight: resolve({ ...base, ...sbs, ...reader, ...readerLight, ...sbsReader, ...sbsReaderLight }),
```

Mettre à jour le commentaire d'en-tête du fichier. `declarationsOf` compare les sélecteurs sans espaces : `[data-ambiance="sidi_bou_said"] [data-reader]` et la règle du CSS se compactent pareil.

Run: `pnpm test tests/unit/a11y/contrast.test.ts`
Expected: PASS.

- [ ] **Step 3 : Ajouter les couples B2 au test de contrastes**

À la fin de `tokenContrast.test.ts` :

```ts
describe("contrastes des tokens : Sidi Bou Saïd en clair", () => checkPairs(scopes.sbsLight, APP_PAIRS));
describe("contrastes des tokens : Sidi Bou Saïd en sombre", () => checkPairs(scopes.sbsDark, APP_PAIRS));
describe("contrastes des tokens : lecteur Sidi Bou Saïd", () => checkPairs(scopes.sbsReader, READER_PAIRS));
describe("contrastes des tokens : lecteur Sidi Bou Saïd clair", () => checkPairs(scopes.sbsReaderLight, READER_PAIRS));

describe("cohérence des tokens Sidi Bou Saïd", () => {
  it("le sombre demandé par le système redit exactement le sombre explicite", () => {
    expect(scopes.sbsSystemDark).toEqual(scopes.sbsDarkOverrides);
  });

  it("le sombre redéfinit chaque couleur du sombre B1 (sinon le clair B2, plus bas dans le fichier, le masquerait)", () => {
    const names = Object.keys(scopes.darkOverrides).filter((name) => name.startsWith("--color-"));
    expect(names.filter((name) => scopes.sbsDarkOverrides[name] === undefined)).toEqual([]);
  });
});
```

Ajouter aussi le couple de dégradé B2 :

```ts
  it.each([["#1F5FBF", "cobalt, B2"], ["#0B1E4D", "nuit, B2"]])("blanc sur %s (%s) ≥ 4,5:1", (bg) => {
    expect(contrastRatio("#FFFFFF", bg)).toBeGreaterThanOrEqual(TEXT);
  });
```

dans le `describe` des dégradés de la tâche 1.

Run: `pnpm test tests/unit/a11y`
Expected: FAIL, bloc `[data-ambiance="sidi_bou_said"]` introuvable.

- [ ] **Step 4 : Écrire les blocs B2**

À la fin de la section des couleurs de `design-tokens.css`, après les blocs du sombre B1 :

```css
/* ---------- Ambiance Sidi Bou Saïd (spec § 3.3) ----------
 * Même cascade que Coucher de soleil, un cran plus précise : [data-ambiance] (clair), puis
 * [data-ambiance][data-theme="dark"] et le bloc système ci-dessous (sombre). Le sombre redéfinit TOUTES les
 * couleurs, sinon le clair B2 (même précision que [data-theme="dark"], plus bas dans le fichier) l'emporterait. */
[data-ambiance="sidi_bou_said"] { /* B2 clair */ }
[data-ambiance="sidi_bou_said"][data-theme="dark"] { /* B2 sombre */ }
```

Ajouter dans le **même** bloc `@media (prefers-color-scheme: dark)` que B1, après la règle existante :

```css
  :root[data-ambiance="sidi_bou_said"]:not([data-theme="light"]) { /* B2 sombre, mêmes valeurs */ }
```

Valeurs :

| Token | B2 clair | B2 sombre (deux blocs) |
|---|---|---|
| `--color-bg-primary` | `#F6F8FB` | `#0A1024` |
| `--color-bg-secondary` | `#E8EDF5` | `#141C38` |
| `--color-bg-tertiary` | `#DFE6F0` | `#1B2445` |
| `--color-bg-selected` | `#D3DCEA` | `#24305A` |
| `--color-bg-inverse` | `#17151C` | `#F4F1EA` |
| `--color-text-primary` | `#17151C` | `#F4F1EA` |
| `--color-text-secondary` | `#444957` | `#C3C8DA` |
| `--color-text-tertiary` | `#565C6B` | `#A6ADC4` |
| `--color-text-inverse` | `#F6F8FB` | `#0A1024` |
| `--color-text-link` | `#1A54A8` | `#8DB8FF` |
| `--color-border-primary` | `#7A8396` | `#6F7AA3` |
| `--color-border-secondary` | `#DCE3EE` | `#222B4A` |
| `--color-border-focus` | `#1A54A8` | `#F5D58A` |
| `--color-accent-primary` | `#1F5FBF` | `#4C8DFF` |
| `--color-accent-primary-hover` | `#1A51A3` | `#6AA0FF` |
| `--color-accent-primary-active` | `#154487` | `#3F80F5` |
| `--color-on-accent` | `#FFFFFF` | `#0A1024` |
| `--color-accent-secondary` | `#1F5FBF` | `#F5D58A` |
| `--color-status-success` / `-bg` | `#1A5E40` / `#DDF1E6` | `#6CD3A8` / `#11291F` |
| `--color-status-warning` / `-bg` | `#7A4F00` / `#FBEFD6` | `#F5D58A` / `#2E2610` |
| `--color-status-error` / `-bg` | `#A3221B` / `#FBE4E2` | `#FF9A8F` / `#3A1820` |
| `--color-status-info` / `-bg` | `#1A54A8` / `#E3ECFA` | `#8DB8FF` / `#16244A` |
| `--color-surface-overlay` | `rgba(10, 16, 36, 0.44)` | `rgba(2, 6, 20, 0.64)` |

Le bloc clair B2 définit aussi les dégradés :

```css
  --gradient-hero: radial-gradient(120% 90% at 100% 0%, #F5D58A 0%, #3FA9D9 30%, #1F5FBF 62%, #0B1E4D 100%);
  --gradient-text: linear-gradient(100deg, #F5D58A, #3FA9D9 45%, #1F5FBF);
  --gradient-glow: radial-gradient(90% 40% at 100% 0%, rgba(63, 169, 217, 0.22), transparent 70%);
  --cover-1: linear-gradient(135deg, #3FA9D9, #0B1E4D);
  --cover-2: linear-gradient(135deg, #F5D58A, #1F5FBF);
  --cover-3: linear-gradient(135deg, #8FD3E8, #2F6BFF);
  --cover-4: linear-gradient(135deg, #5EC2E6, #163A8C);
  --cover-5: linear-gradient(135deg, #E9C46A, #2A4FA8);
```

Les ombres des blocs sombres B2 valent `none`, comme en B1.

Lecteur, à placer **après** les blocs `[data-reader]` de B1 :

```css
[data-ambiance="sidi_bou_said"] [data-reader] {
  --reader-bg: #0A1633;
  --reader-text: #F3EFE6;               /* 15,6:1 */
  --reader-text-secondary: #B7BDD3;
  --reader-translit: #C9CEDF;
  --reader-accent: #F5D58A;             /* or jasmin */
  --reader-accent-text: #F5D58A;
  --reader-on-accent: #0A1633;
  --reader-control-bg: #1A2650;
  --reader-control-bg-pressed: #233164;
  --reader-control-text: #F3EFE6;
  --reader-divider: #1E2A52;
  --reader-focus: #F5D58A;
  --reader-glow: var(--gradient-glow);
}

/* Redéfinit tout ce que le bloc précédent définit : à précision égale, il passerait sinon devant le thème clair. */
[data-ambiance="sidi_bou_said"] [data-reader][data-reader-theme="light"] {
  --reader-bg: #F6F8FB;
  --reader-text: #17151C;
  --reader-text-secondary: #444957;
  --reader-translit: #444957;
  --reader-accent: #1F5FBF;
  --reader-accent-text: #1A54A8;
  --reader-on-accent: #FFFFFF;
  --reader-control-bg: #E8EDF5;
  --reader-control-bg-pressed: #D3DCEA;
  --reader-control-text: #17151C;
  --reader-divider: #DCE3EE;
  --reader-focus: #1A54A8;
  --reader-glow: none;
}
```

- [ ] **Step 5 : Lancer les tests**

Run: `pnpm test tests/unit/a11y`
Expected: PASS.

- [ ] **Step 6 : Vérifier à l'œil et commiter**

Dans le navigateur, sur `/`, exécuter `document.documentElement.dataset.ambiance = "sidi_bou_said"`, puis basculer le thème du système : bleus en clair et en sombre, aucun reste de corail hors du logo (qui garde les couleurs de Coucher de soleil).

```bash
git add src/app/design-tokens.css tests/unit/a11y
git commit -m "feat(design): tokens de l'ambiance Sidi Bou Saïd"
```

---

### Task 6 : Règle de lecture des préférences d'apparence

**Files:**
- Create: `src/lib/appearance/appearance.ts`
- Test: `tests/unit/appearance/appearance.test.ts`

**Interfaces:**
- Produces :

```ts
export const AMBIANCES = ["soleil", "sidi_bou_said"] as const;
export type Ambiance = (typeof AMBIANCES)[number];
export const COLOR_MODES = ["system", "light", "dark"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];
export const APPEARANCE_COOKIE = "ghnaya-apparence";
export interface Appearance { ambiance: Ambiance; mode: ColorMode }
export const DEFAULT_APPEARANCE: Appearance;
export function isAmbiance(value: unknown): value is Ambiance;
export function isColorMode(value: unknown): value is ColorMode;
export function parseAppearanceCookie(value: string | undefined): Partial<Appearance>;
export function formatAppearanceCookie(appearance: Appearance): string;
export function resolveAppearance(
  user: { ambiance: Ambiance | null; colorMode: ColorMode | null } | null,
  cookie: string | undefined,
): Appearance;
export function appearanceAttributes(appearance: Appearance): { "data-ambiance": Ambiance; "data-theme"?: "light" | "dark" };
```

- [ ] **Step 1 : Écrire le test**

`tests/unit/appearance/appearance.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import {
  appearanceAttributes,
  DEFAULT_APPEARANCE,
  formatAppearanceCookie,
  parseAppearanceCookie,
  resolveAppearance,
} from "@/lib/appearance/appearance";

describe("parseAppearanceCookie", () => {
  it("lit l'ambiance et le mode", () => {
    expect(parseAppearanceCookie("sidi_bou_said.dark")).toEqual({ ambiance: "sidi_bou_said", mode: "dark" });
  });

  it("garde la partie valide et ignore le reste", () => {
    expect(parseAppearanceCookie("soleil.violet")).toEqual({ ambiance: "soleil" });
    expect(parseAppearanceCookie("x.light")).toEqual({ mode: "light" });
    expect(parseAppearanceCookie("n'importe quoi")).toEqual({});
    expect(parseAppearanceCookie(undefined)).toEqual({});
  });
});

describe("formatAppearanceCookie", () => {
  it("relit ce qu'il écrit", () => {
    const appearance = { ambiance: "sidi_bou_said", mode: "light" } as const;
    expect(parseAppearanceCookie(formatAppearanceCookie(appearance))).toEqual(appearance);
  });
});

describe("resolveAppearance (spec § 4.2)", () => {
  it("vaut Coucher de soleil, mode système, sans compte ni cookie", () => {
    expect(resolveAppearance(null, undefined)).toEqual(DEFAULT_APPEARANCE);
    expect(DEFAULT_APPEARANCE).toEqual({ ambiance: "soleil", mode: "system" });
  });

  it("prend le cookie pour un visiteur", () => {
    expect(resolveAppearance(null, "sidi_bou_said.dark")).toEqual({ ambiance: "sidi_bou_said", mode: "dark" });
  });

  it("préfère le compte au cookie, réglage par réglage", () => {
    const user = { ambiance: "soleil", colorMode: null } as const;
    expect(resolveAppearance(user, "sidi_bou_said.dark")).toEqual({ ambiance: "soleil", mode: "dark" });
  });
});

describe("appearanceAttributes", () => {
  it("n'écrit pas data-theme en mode système", () => {
    expect(appearanceAttributes({ ambiance: "soleil", mode: "system" })).toEqual({ "data-ambiance": "soleil" });
  });

  it("écrit data-theme en clair ou en sombre", () => {
    expect(appearanceAttributes({ ambiance: "sidi_bou_said", mode: "dark" })).toEqual({
      "data-ambiance": "sidi_bou_said",
      "data-theme": "dark",
    });
  });
});
```

Run: `pnpm test tests/unit/appearance`
Expected: FAIL, module introuvable.

- [ ] **Step 2 : Écrire le module**

`src/lib/appearance/appearance.ts` :

```ts
/**
 * Préférences d'apparence (spec § 4) : ambiance et mode, indépendants. Fonctions pures, partagées par le
 * layout (serveur), l'action d'écriture et l'écran Apparence. Les mêmes valeurs servent partout : enum en
 * base, cookie et attributs de <html>.
 */

export const AMBIANCES = ["soleil", "sidi_bou_said"] as const;
export type Ambiance = (typeof AMBIANCES)[number];

export const COLOR_MODES = ["system", "light", "dark"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

export const APPEARANCE_COOKIE = "ghnaya-apparence";

export interface Appearance {
  ambiance: Ambiance;
  mode: ColorMode;
}

export const DEFAULT_APPEARANCE: Appearance = { ambiance: "soleil", mode: "system" };

export const isAmbiance = (value: unknown): value is Ambiance => AMBIANCES.includes(value as Ambiance);
export const isColorMode = (value: unknown): value is ColorMode => COLOR_MODES.includes(value as ColorMode);

/** Cookie `<ambiance>.<mode>` : chaque moitié valide est gardée, le reste ignoré. */
export function parseAppearanceCookie(value: string | undefined): Partial<Appearance> {
  const [ambiance, mode] = (value ?? "").split(".");
  return {
    ...(isAmbiance(ambiance) ? { ambiance } : {}),
    ...(isColorMode(mode) ? { mode } : {}),
  };
}

export const formatAppearanceCookie = ({ ambiance, mode }: Appearance): string => `${ambiance}.${mode}`;

/** Chaque réglage : celui du compte s'il est renseigné, sinon celui du cookie, sinon la valeur par défaut. */
export function resolveAppearance(
  user: { ambiance: Ambiance | null; colorMode: ColorMode | null } | null,
  cookie: string | undefined,
): Appearance {
  const fromCookie = parseAppearanceCookie(cookie);
  return {
    ambiance: user?.ambiance ?? fromCookie.ambiance ?? DEFAULT_APPEARANCE.ambiance,
    mode: user?.colorMode ?? fromCookie.mode ?? DEFAULT_APPEARANCE.mode,
  };
}

/** Attributs de <html> : data-theme est absent en mode système (design-tokens.css suit alors le système). */
export function appearanceAttributes({ ambiance, mode }: Appearance): {
  "data-ambiance": Ambiance;
  "data-theme"?: "light" | "dark";
} {
  return mode === "system" ? { "data-ambiance": ambiance } : { "data-ambiance": ambiance, "data-theme": mode };
}
```

Run: `pnpm test tests/unit/appearance`
Expected: PASS.

- [ ] **Step 3 : Commiter**

```bash
git add src/lib/appearance tests/unit/appearance
git commit -m "feat(apparence): règle de lecture des préférences (compte, cookie, défaut)"
```

---

### Task 7 : Préférences en base, action, layout et écran Apparence

**Files:**
- Modify: `src/lib/db/schema.ts` (enums et colonnes)
- Create: `drizzle/0006_*.sql` (généré)
- Modify: `src/lib/auth/auth.ts` (`additionalFields`)
- Modify: `src/lib/auth/types.ts` (`CurrentUser.ambiance`, `CurrentUser.colorMode`)
- Modify: `src/lib/account/write.ts` (`setUserAppearance`)
- Create: `src/app/actions/appearance.ts`
- Modify: `src/app/layout.tsx`
- Create: `src/app/moi/apparence/page.tsx`, `src/components/me/AppearanceOptions.tsx`
- Modify: `src/app/moi/page.tsx` (entrée « Apparence »), `messages/fr.json`, `messages/ar.json`
- Test: `tests/unit/auth/currentUser.test.ts`, `tests/integration/account.test.ts`, `tests/e2e/appearance.spec.ts`

**Interfaces:**
- Consumes : tout le module de la tâche 6.
- Produces :
  - `CurrentUser.ambiance: Ambiance | null`, `CurrentUser.colorMode: ColorMode | null`
  - `setUserAppearance(db: Db, userId: string, appearance: Appearance): Promise<void>`
  - action `setAppearance(formData: FormData): Promise<void>` (champs facultatifs `ambiance` et `mode`)

- [ ] **Step 1 : Test unitaire de `toCurrentUser`**

Dans `tests/unit/auth/currentUser.test.ts`, ajouter `ambiance: null, colorMode: null` à l'objet attendu du premier test, et :

```ts
  it("lit l'ambiance et le mode quand ils sont valides, null sinon", () => {
    expect(toCurrentUser({ ...base, ambiance: "sidi_bou_said", colorMode: "dark" }, [])).toMatchObject({
      ambiance: "sidi_bou_said",
      colorMode: "dark",
    });
    expect(toCurrentUser({ ...base, ambiance: "violet", colorMode: 3 }, [])).toMatchObject({
      ambiance: null,
      colorMode: null,
    });
  });
```

Run: `pnpm test tests/unit/auth/currentUser.test.ts`
Expected: FAIL.

- [ ] **Step 2 : Lire les champs dans `toCurrentUser`**

Dans `src/lib/auth/types.ts` :

```ts
import { isAmbiance, isColorMode, type Ambiance, type ColorMode } from "@/lib/appearance/appearance";
```

Ajouter à `CurrentUser` :

```ts
  /** Ambiance choisie dans Apparence ; `null` : jamais choisie (le cookie ou le défaut s'applique). */
  ambiance: Ambiance | null;
  colorMode: ColorMode | null;
```

à `SessionUserFields` : `ambiance?: unknown; colorMode?: unknown;`, et au `return` de `toCurrentUser` :

```ts
    ambiance: isAmbiance(user.ambiance) ? user.ambiance : null,
    colorMode: isColorMode(user.colorMode) ? user.colorMode : null,
```

Run: `pnpm test tests/unit/auth`
Expected: PASS.

- [ ] **Step 3 : Schéma et migration**

Dans `src/lib/db/schema.ts`, importer `AMBIANCES` et `COLOR_MODES` depuis `@/lib/appearance/appearance`, puis :

```ts
export const ambianceEnum = pgEnum("ambiance", AMBIANCES);
export const colorModeEnum = pgEnum("color_mode", COLOR_MODES);
```

et dans `users`, après `locale` :

```ts
    // Apparence (spec § 4.2) : NULL tant que la personne n'a rien choisi.
    ambiance: ambianceEnum("ambiance"),
    colorMode: colorModeEnum("color_mode"),
```

Run: `pnpm db:generate`
Expected: un fichier `drizzle/0006_<nom>.sql` qui crée les deux types et ajoute deux colonnes nullables. Le renommer `drizzle/0006_users_appearance.sql`, et mettre à jour le champ `tag` correspondant dans `drizzle/meta/_journal.json`.

Run: `pnpm db:migrate`
Expected: migration appliquée sans erreur.

Dans `src/lib/auth/auth.ts`, ajouter à `additionalFields` :

```ts
        ambiance: { type: ["soleil", "sidi_bou_said"], required: false, input: false },
        colorMode: { type: ["system", "light", "dark"], required: false, input: false },
```

- [ ] **Step 4 : Test d'intégration de l'écriture**

Dans `tests/integration/account.test.ts`, ajouter (avec les imports de `setUserAppearance`, `users` et `eq`) :

```ts
  it("enregistre l'ambiance et le mode avec le compte", async () => {
    const leila = await insertUser();
    expect((await db.select().from(users).where(eq(users.id, leila.id)))[0]).toMatchObject({ ambiance: null, colorMode: null });
    await setUserAppearance(db, leila.id, { ambiance: "sidi_bou_said", mode: "light" });
    expect((await db.select().from(users).where(eq(users.id, leila.id)))[0]).toMatchObject({
      ambiance: "sidi_bou_said",
      colorMode: "light",
    });
  });
```

Run: `pnpm test:integration tests/integration/account.test.ts`
Expected: FAIL, `setUserAppearance` n'existe pas.

Dans `src/lib/account/write.ts` :

```ts
/** Apparence (spec § 4.2), gardée avec le compte. Le cookie `ghnaya-apparence` est écrit par l'action. */
export async function setUserAppearance(db: Db, userId: string, { ambiance, mode }: Appearance): Promise<void> {
  await db.update(users).set({ ambiance, colorMode: mode, updatedAt: new Date() }).where(eq(users.id, userId));
}
```

(import `type Appearance` depuis `@/lib/appearance/appearance`).

Run: `pnpm test:integration tests/integration/account.test.ts`
Expected: PASS.

- [ ] **Step 5 : Action serveur**

Lire le guide des actions serveur et de `cookies()` dans `node_modules/next/dist/docs/`. `src/app/actions/appearance.ts` :

```ts
"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { setUserAppearance } from "@/lib/account/write";
import {
  APPEARANCE_COOKIE,
  formatAppearanceCookie,
  isAmbiance,
  isColorMode,
  resolveAppearance,
} from "@/lib/appearance/appearance";
import { db } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/session";

/** Change l'ambiance, le mode, ou les deux (champs `ambiance` et `mode`, chacun facultatif). Sur le modèle de setLocale. */
export async function setAppearance(formData: FormData): Promise<void> {
  const ambiance = formData.get("ambiance");
  const mode = formData.get("mode");
  const store = await cookies();
  const user = await getCurrentUser();
  const current = resolveAppearance(user, store.get(APPEARANCE_COOKIE)?.value);
  const next = {
    ambiance: isAmbiance(ambiance) ? ambiance : current.ambiance,
    mode: isColorMode(mode) ? mode : current.mode,
  };
  store.set(APPEARANCE_COOKIE, formatAppearanceCookie(next), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  if (user) await setUserAppearance(db, user.id, next);
  revalidatePath("/", "layout");
}
```

- [ ] **Step 6 : Attributs posés par le layout**

Dans `src/app/layout.tsx` :

```tsx
import { cookies } from "next/headers";
import { APPEARANCE_COOKIE, appearanceAttributes, resolveAppearance } from "@/lib/appearance/appearance";
// …
  const [locale, user, store] = await Promise.all([getLocale(), getCurrentUser(), cookies()]);
  const appearance = resolveAppearance(user, store.get(APPEARANCE_COOKIE)?.value);

  return (
    <html lang={locale} dir={isRtl(locale) ? "rtl" : "ltr"} className={fontVariables} {...appearanceAttributes(appearance)}>
```

- [ ] **Step 7 : Textes**

Dans `messages/fr.json`, ajouter à `me` : `"appearance": "Apparence"`, `"appearanceDiscoverTitle": "Nouvelle ambiance : Sidi Bou Saïd"`, `"appearanceDiscoverBody": "Des bleus de mer et un or de jasmin, en clair comme en sombre."`, `"appearanceDiscoverAction": "Voir l'apparence"`, `"appearanceDiscoverDismiss": "Fermer"` ; et une nouvelle section :

```json
"appearance": {
  "title": "Apparence",
  "ambiance": "Ambiance",
  "soleil": "Coucher de soleil",
  "soleilHint": "Festive · par défaut",
  "sidi_bou_said": "Sidi Bou Saïd",
  "sidi_bou_saidHint": "Calme · bleus et or",
  "mode": "Mode",
  "system": "Système",
  "light": "Clair",
  "dark": "Sombre",
  "systemHint": "« Système » suit le réglage du téléphone.",
  "reader": "Lecteur de séance",
  "readerHint": "Le lecteur reste sombre par défaut et garde son propre bouton clair / sombre. Ses accents suivent votre ambiance."
}
```

Dans `messages/ar.json` :

`me` : `"appearance": "المظهر"`, `"appearanceDiscoverTitle": "أجواء جديدة: سيدي بو سعيد"`, `"appearanceDiscoverBody": "زُرقة البحر وذهب الياسمين، في الوضع الفاتح والداكن."`, `"appearanceDiscoverAction": "عرض المظهر"`, `"appearanceDiscoverDismiss": "إغلاق"` ;

```json
"appearance": {
  "title": "المظهر",
  "ambiance": "الأجواء",
  "soleil": "غروب الشمس",
  "soleilHint": "احتفالية · الافتراضية",
  "sidi_bou_said": "سيدي بو سعيد",
  "sidi_bou_saidHint": "هادئة · أزرق وذهبي",
  "mode": "الوضع",
  "system": "النظام",
  "light": "فاتح",
  "dark": "داكن",
  "systemHint": "«النظام» يتبع إعداد الهاتف.",
  "reader": "قارئ الجلسة",
  "readerHint": "يبقى القارئ داكنًا افتراضيًا ويحتفظ بزرّه الخاص للفاتح والداكن. ألوانه تتبع أجواءكم."
}
```

- [ ] **Step 8 : Écran Apparence**

`src/components/me/AppearanceOptions.tsx` (client) : les boutons envoient le formulaire (ça marche sans JavaScript) et, avec JavaScript, appliquent le choix à `<html>` tout de suite.

```tsx
"use client";

import { useTranslations } from "next-intl";
import { setAppearance } from "@/app/actions/appearance";
import { AMBIANCES, appearanceAttributes, COLOR_MODES, type Appearance } from "@/lib/appearance/appearance";

/** Applique le choix à <html> avant la réponse du serveur : le changement est immédiat (spec § 4.1). */
function applyNow(next: Appearance) {
  const html = document.documentElement;
  const attrs = appearanceAttributes(next);
  html.dataset.ambiance = attrs["data-ambiance"];
  if (attrs["data-theme"]) html.dataset.theme = attrs["data-theme"];
  else delete html.dataset.theme;
}

export function AppearanceOptions({ current }: { current: Appearance }) {
  const t = useTranslations("appearance");
  return (
    <form action={setAppearance} className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-3 text-xs font-semibold tracking-wide text-ink-2 uppercase">{t("ambiance")}</legend>
        <div className="grid grid-cols-2 gap-3">
          {AMBIANCES.map((ambiance) => (
            <button
              key={ambiance}
              type="submit"
              name="ambiance"
              value={ambiance}
              aria-pressed={current.ambiance === ambiance}
              onClick={() => applyNow({ ...current, ambiance })}
              className="rounded-lg border-2 border-transparent bg-card p-2 text-start aria-pressed:border-accent"
            >
              <span
                aria-hidden="true"
                data-ambiance={ambiance}
                className="relative block h-24 overflow-hidden rounded-md bg-(image:--gradient-hero)"
              >
                <span className="absolute end-2 top-0 font-graphic text-4xl leading-[1.3] text-white opacity-30">غناية</span>
              </span>
              <span className="mt-2 block px-1 text-sm font-semibold">{t(ambiance)}</span>
              <span className="block px-1 text-xs text-ink-2">{t(`${ambiance}Hint`)}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-3 text-xs font-semibold tracking-wide text-ink-2 uppercase">{t("mode")}</legend>
        <div className="flex rounded-full bg-card p-1">
          {COLOR_MODES.map((mode) => (
            <button
              key={mode}
              type="submit"
              name="mode"
              value={mode}
              aria-pressed={current.mode === mode}
              onClick={() => applyNow({ ...current, mode })}
              className="min-h-11 flex-1 rounded-full text-sm font-medium text-ink-2 aria-pressed:bg-inverse aria-pressed:text-ink-inverse"
            >
              {t(mode)}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-ink-2">{t("systemHint")}</p>
      </fieldset>
    </form>
  );
}
```

L'aperçu de chaque carte porte son propre `data-ambiance` : le bloc `[data-ambiance="sidi_bou_said"]` de `design-tokens.css` redéfinit `--gradient-hero` sur cet élément. Pour que l'aperçu B1 montre bien B1 dans une page en B2, ajouter en tête du bloc `:root, [data-theme="light"]` le sélecteur `[data-ambiance="soleil"]` **uniquement pour les dégradés**, dans un petit bloc à part :

```css
/* Aperçus de l'écran Apparence : un élément peut demander les dégradés de Coucher de soleil dans une page en Sidi Bou Saïd. */
[data-ambiance="soleil"] {
  --gradient-hero: radial-gradient(120% 90% at 100% 0%, #FFB547 0%, #FF6B4A 35%, #8A2BE2 75%, #2A1B4D 100%);
}
```

placé **après** les blocs B2.

`src/app/moi/apparence/page.tsx` :

```tsx
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { AppearanceOptions } from "@/components/me/AppearanceOptions";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { APPEARANCE_COOKIE, resolveAppearance } from "@/lib/appearance/appearance";
import { getCurrentUser } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("appearance"))("title") };
}

/** Apparence (spec § 4.1) : ouverte aux visiteurs (cookie seul). */
export default async function AppearancePage() {
  const t = await getTranslations("appearance");
  const [user, store] = await Promise.all([getCurrentUser(), cookies()]);
  const current = resolveAppearance(user, store.get(APPEARANCE_COOKIE)?.value);
  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/moi" backToHistory />
      <PageMain>
        <AppearanceOptions current={current} />
        <h2 className="mt-8 mb-2 text-xs font-semibold tracking-wide text-ink-2 uppercase">{t("reader")}</h2>
        <p className="text-sm text-ink-2">{t("readerHint")}</p>
      </PageMain>
    </>
  );
}
```

Dans `src/app/moi/page.tsx`, dans `SettingsList`, ajouter avant la langue :

```tsx
      <MenuLink href="/moi/apparence" Icon={Palette} label={t("appearance")} />
```

(`Palette` vient de `lucide-react`.)

- [ ] **Step 9 : Test de bout en bout**

`tests/e2e/appearance.spec.ts` :

```ts
import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

test("un visiteur choisit Sidi Bou Saïd en sombre, et le retrouve après rechargement", async ({ page }) => {
  await page.goto("/moi/apparence");
  await expect(page.locator("html")).toHaveAttribute("data-ambiance", "soleil");
  await page.getByRole("button", { name: /Sidi Bou Saïd/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-ambiance", "sidi_bou_said");
  await page.getByRole("button", { name: "Sombre" }).click();
  await expect(page.getByRole("button", { name: "Sombre" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  // Posés par le serveur : présents dès le HTML, sans attendre l'hydratation.
  await expect(page.locator("html")).toHaveAttribute("data-ambiance", "sidi_bou_said");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("le choix d'un membre suit son compte sur un autre navigateur", async ({ page, browser }) => {
  await signIn(page, "leila@example.com", "/moi/apparence");
  await page.getByRole("button", { name: /Sidi Bou Saïd/ }).click();
  await expect(page.getByRole("button", { name: /Sidi Bou Saïd/ })).toHaveAttribute("aria-pressed", "true");

  const other = await browser.newContext();
  const second = await other.newPage();
  await signIn(second, "leila@example.com", "/");
  await expect(second.locator("html")).toHaveAttribute("data-ambiance", "sidi_bou_said");
  await other.close();
});
```

Run: `pnpm test:e2e tests/e2e/appearance.spec.ts`
Expected: PASS. Vérifier aussi `pnpm test && pnpm typecheck && pnpm lint`.

- [ ] **Step 10 : Commiter**

```bash
git add src drizzle messages tests
git commit -m "feat(apparence): écran Apparence, préférence en base et en cookie, sans flash"
```

---

### Task 8 : La langue quitte l'en-tête, encart de découverte

**Files:**
- Modify: `src/components/shell/PageHeader.tsx` (prop `withLocaleSwitcher` retirée)
- Modify: `src/components/shell/TabBar.tsx` (prop `localeSwitcher` retirée)
- Modify: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/rejoindre/[code]/page.tsx` (appels)
- Create: `src/components/me/AppearanceDiscover.tsx`
- Modify: `src/app/moi/page.tsx`
- Test : les tests e2e qui changent la langue depuis l'en-tête (à trouver à l'étape 1)

**Interfaces:**
- Consumes : les clés `me.appearanceDiscover*` de la tâche 7, `useLocalStorage` (`src/lib/useLocalStorage.ts`).

- [ ] **Step 1 : Repérer les usages**

Run: `grep -rn "withLocaleSwitcher\|localeSwitcher\|العربية\|name: \"ع\"" src tests/e2e`

- [ ] **Step 2 : Retirer la bascule des en-têtes**

Dans `PageHeader.tsx`, le type devient `{ variant: "root" }` et la branche root rend `<RootHeaderBar homeLabel={t("app.name")} />` (avec l'avatar ou « Se connecter » en enfant, voir la tâche 10). Retirer l'import de `LocaleSwitcher`. Dans `TabBar.tsx`, retirer la prop `localeSwitcher` et le bloc `{localeSwitcher && pathname === "/" ? … : null}`. Dans `layout.tsx`, retirer `localeSwitcher={<LocaleSwitcher />}` et l'import. Retirer `withLocaleSwitcher` des pages.

Les tests e2e qui changeaient la langue depuis l'accueil passent par `/moi` (« Langue » y est déjà).

- [ ] **Step 3 : Encart de découverte**

`src/components/me/AppearanceDiscover.tsx` :

```tsx
"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { useLocalStorage } from "@/lib/useLocalStorage";

const KEY = "ghnaya.appearance.discoverDismissed";

/** Faux au rendu serveur et à l'hydratation, vrai ensuite. */
const useMounted = () => useSyncExternalStore(() => () => {}, () => true, () => false);

/** Une seule fois : l'ambiance Sidi Bou Saïd existe (spec § 4.4). Rien n'est rendu côté serveur, ni après fermeture. */
export function AppearanceDiscover() {
  const t = useTranslations("me");
  const [dismissed, setDismissed] = useLocalStorage(KEY);
  // `null` au rendu serveur et à l'hydratation (contrat de useLocalStorage), puis la valeur lue : on attend
  // le montage pour ne pas confondre « pas encore lu » et « jamais fermé ».
  const mounted = useMounted();
  if (!mounted || dismissed === "1") return null;
  return (
    <aside data-ambiance="sidi_bou_said" className="relative overflow-hidden rounded-lg bg-(image:--gradient-hero) p-4 text-white">
      <p className="font-semibold">{t("appearanceDiscoverTitle")}</p>
      <p className="mt-1 text-sm">{t("appearanceDiscoverBody")}</p>
      <div className="mt-3 flex gap-2">
        <Link href="/moi/apparence" className="inline-flex min-h-11 items-center rounded-full bg-white px-4 font-semibold text-[#0A1024]">
          {t("appearanceDiscoverAction")}
        </Link>
        <button type="button" onClick={() => setDismissed("1")} className="min-h-11 rounded-full px-4 font-medium">
          {t("appearanceDiscoverDismiss")}
        </button>
      </div>
    </aside>
  );
}
```

`text-[#0A1024]` est la seule couleur en dur tolérée : le texte d'un bouton blanc posé sur un dégradé, hors des tokens (le noter en commentaire). Vérifier la signature exacte de `useLocalStorage` (valeur et fonction d'écriture) en tête de `src/lib/useLocalStorage.ts`.

L'afficher en tête de `src/app/moi/page.tsx` pour un membre connecté.

- [ ] **Step 4 : Vérifier et commiter**

Run: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e`
Expected: PASS.

```bash
git add src tests
git commit -m "feat(apparence): la langue se règle dans Moi, encart de découverte de Sidi Bou Saïd"
```

---

### Task 9 : Date de séance en base, et choix de la séance mise en avant

**Files:**
- Modify: `src/lib/db/schema.ts` (`playlists.sessionAt`)
- Create: `drizzle/0007_playlists_session_at.sql` (généré)
- Modify: `src/types/catalog.ts` (`Playlist.sessionAt`, `Playlist.createdByName`)
- Modify: `src/lib/playlist/queries.ts`
- Modify: `src/lib/playlist/write.ts` (`setPlaylistSessionAt`)
- Create: `src/lib/playlist/session.ts`
- Modify: `src/app/actions/playlist.ts` (`setSessionAtAction`)
- Test: `tests/unit/playlist/session.test.ts`, `tests/integration/playlists.test.ts`

**Interfaces:**
- Produces :
  - `Playlist.sessionAt: string | null` (ISO 8601) et `Playlist.createdByName: string | null`
  - `setPlaylistSessionAt(db: Db, playlistId: string, sessionAt: Date | null): Promise<void>`
  - `featuredSession(playlists: Playlist[], now: Date): Playlist | null`
  - `SESSION_LIVE_HOURS = 3`
  - `type SessionWhen = { kind: "live" } | { kind: "today" | "tomorrow" | "weekday" | "date"; time: Date } | { kind: "past" }`
  - `sessionWhen(sessionAt: Date, now: Date): SessionWhen`
  - action `setSessionAtAction(playlistId: string, iso: string): Promise<{ ok: true } | { ok: false; error: "invalid" | "forbidden" }>` (`iso` : une date ISO 8601 complète, convertie par le client depuis l'heure locale saisie, ou `""` pour effacer)

- [ ] **Step 1 : Tests des fonctions pures**

`tests/unit/playlist/session.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import { featuredSession, sessionWhen } from "@/lib/playlist/session";
import type { Playlist } from "@/types/catalog";

const playlist = (id: string, updatedAt: string, sessionAt: string | null = null): Playlist => ({
  id,
  name: id,
  club: { slug: "jasmins", name: "Les Jasmins" },
  ownerId: null,
  items: [],
  updatedAt,
  sessionAt,
  createdByName: null,
});

const NOW = new Date("2026-12-03T18:00:00Z");

describe("featuredSession (spec § 5.2)", () => {
  it("prend la prochaine séance datée", () => {
    const list = [
      playlist("lointaine", "2026-12-01T00:00:00Z", "2026-12-20T19:30:00Z"),
      playlist("proche", "2026-11-01T00:00:00Z", "2026-12-04T19:30:00Z"),
      playlist("récente", "2026-12-03T17:00:00Z"),
    ];
    expect(featuredSession(list, NOW)?.id).toBe("proche");
  });

  it("garde une séance commencée depuis moins de 3 h", () => {
    const list = [playlist("en cours", "2026-11-01T00:00:00Z", "2026-12-03T16:30:00Z"), playlist("demain", "2026-11-01T00:00:00Z", "2026-12-04T19:00:00Z")];
    expect(featuredSession(list, NOW)?.id).toBe("en cours");
  });

  it("ignore les séances passées depuis plus de 3 h, et prend alors la plus récemment modifiée", () => {
    const list = [playlist("passée", "2026-12-03T17:59:00Z", "2026-12-02T19:00:00Z"), playlist("modifiée", "2026-12-03T17:00:00Z")];
    expect(featuredSession(list, NOW)?.id).toBe("passée");
  });

  it("renvoie null sans playlist", () => {
    expect(featuredSession([], NOW)).toBeNull();
  });
});

describe("sessionWhen", () => {
  // Les comparaisons de jours se font dans le fuseau du processus : les tests fixent TZ=UTC (voir l'étape 2).
  it("dit « en cours » pendant 3 h après le début", () => {
    expect(sessionWhen(new Date("2026-12-03T16:00:00Z"), NOW)).toEqual({ kind: "live" });
  });

  it("dit « aujourd'hui », « demain », le jour de la semaine, puis la date", () => {
    expect(sessionWhen(new Date("2026-12-03T20:30:00Z"), NOW).kind).toBe("today");
    expect(sessionWhen(new Date("2026-12-04T20:30:00Z"), NOW).kind).toBe("tomorrow");
    expect(sessionWhen(new Date("2026-12-09T20:30:00Z"), NOW).kind).toBe("weekday");
    expect(sessionWhen(new Date("2026-12-10T20:30:00Z"), NOW).kind).toBe("date");
  });

  it("dit « passée » au-delà de 3 h", () => {
    expect(sessionWhen(new Date("2026-12-03T10:00:00Z"), NOW)).toEqual({ kind: "past" });
  });
});
```

Run: `pnpm test tests/unit/playlist/session.test.ts`
Expected: FAIL (module introuvable).

- [ ] **Step 2 : Écrire `session.ts`**

Les jours se comparent dans le fuseau **du téléphone** : `sessionWhen` est appelée côté client (tâche 10). En test, fixer le fuseau dans le projet `unit` de `vitest.config.mts` : ajouter `env: { TZ: "UTC" }` à son objet `test` (aucun test ne dépend aujourd'hui du fuseau).

```ts
import type { Playlist } from "@/types/catalog";

/** Une séance reste « en cours » 3 h après son début (spec § 5.2). */
export const SESSION_LIVE_HOURS = 3;
const LIVE_MS = SESSION_LIVE_HOURS * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const time = (iso: string) => new Date(iso).getTime();

/**
 * Séance mise en avant sur l'accueil (spec § 5.2) : la playlist datée la plus proche dans le futur, ou commencée
 * depuis moins de 3 h ; à défaut, la plus récemment modifiée.
 */
export function featuredSession(playlists: Playlist[], now: Date): Playlist | null {
  const upcoming = playlists
    .filter((p) => p.sessionAt !== null && time(p.sessionAt) >= now.getTime() - LIVE_MS)
    .sort((a, b) => time(a.sessionAt!) - time(b.sessionAt!));
  if (upcoming.length > 0) return upcoming[0];
  const byUpdate = [...playlists].sort((a, b) => time(b.updatedAt) - time(a.updatedAt));
  return byUpdate[0] ?? null;
}

export type SessionWhen =
  | { kind: "live" }
  | { kind: "today" | "tomorrow" | "weekday" | "date"; time: Date }
  | { kind: "past" };

/** Minuit du jour local de `date`. */
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Quand a lieu la séance, par rapport à maintenant, dans le fuseau local (spec § 5.5). */
export function sessionWhen(sessionAt: Date, now: Date): SessionWhen {
  const delta = sessionAt.getTime() - now.getTime();
  if (delta < -LIVE_MS) return { kind: "past" };
  if (delta <= 0) return { kind: "live" };
  const days = Math.round((startOfDay(sessionAt) - startOfDay(now)) / DAY_MS);
  if (days === 0) return { kind: "today", time: sessionAt };
  if (days === 1) return { kind: "tomorrow", time: sessionAt };
  if (days <= 6) return { kind: "weekday", time: sessionAt };
  return { kind: "date", time: sessionAt };
}
```

Run: `pnpm test tests/unit/playlist/session.test.ts`
Expected: PASS.

- [ ] **Step 3 : Colonne et migration**

Dans `playlists` (`schema.ts`), après `createdBy` :

```ts
    // Date de séance facultative (spec § 5.5) : playlists de club seulement.
    sessionAt: timestamp("session_at", { withTimezone: true }),
```

Run: `pnpm db:generate` puis renommer en `drizzle/0007_playlists_session_at.sql` (et le `tag` du journal), puis `pnpm db:migrate`.

Dans `src/types/catalog.ts`, ajouter à `Playlist` :

```ts
  /** Date de séance (ISO 8601), playlists de club seulement ; `null` sans date. */
  sessionAt: string | null;
  /** Nom de la personne qui l'a créée (« préparée par »), `null` si le compte a été supprimé. */
  createdByName: string | null;
```

Mettre à jour tous les objets `Playlist` construits à la main (mocks, tests) : `grep -rn "updatedAt:" src/mocks tests | grep -v "\.sql"`.

- [ ] **Step 4 : Lecture et écriture, avec test d'intégration**

Dans `tests/integration/playlists.test.ts` :

```ts
  it("enregistre, relit et efface la date de séance d'une playlist de club", async () => {
    const sami = await insertUser({ name: "Sami" });
    const club = await insertClub({ name: "Les Jasmins", animatorId: sami.id });
    const id = await createPlaylist(db, { name: "Séance du jeudi", owner: { clubId: club.id }, createdBy: sami.id });
    expect(await getPlaylist(id)).toMatchObject({ sessionAt: null, createdByName: "Sami" });

    await setPlaylistSessionAt(db, id, new Date("2026-12-04T19:30:00Z"));
    expect((await getPlaylist(id))?.sessionAt).toBe("2026-12-04T19:30:00.000Z");

    await setPlaylistSessionAt(db, id, null);
    expect((await getPlaylist(id))?.sessionAt).toBeNull();
  });
```

Lire la signature réelle de `insertClub` dans `tests/integration/factories.ts` et adapter l'appel.

Run: `pnpm test:integration tests/integration/playlists.test.ts`
Expected: FAIL.

Dans `queries.ts`, ajouter à `Row` `session_at: Date | string | null; created_by_name: string | null;`, à la requête `p.session_at, u.name AS created_by_name` et `LEFT JOIN users u ON u.id = p.created_by`, et à `toPlaylist` :

```ts
  sessionAt: r.session_at ? new Date(r.session_at).toISOString() : null,
  createdByName: r.created_by_name,
```

Dans `write.ts` :

```ts
/** Date de séance (spec § 5.5) ; `null` l'efface. Compte comme une modification (« modifiée hier »). */
export async function setPlaylistSessionAt(db: Db, playlistId: string, sessionAt: Date | null): Promise<void> {
  await db.update(playlists).set({ sessionAt, updatedAt: new Date() }).where(eq(playlists.id, playlistId));
}
```

Run: `pnpm test:integration tests/integration/playlists.test.ts`
Expected: PASS.

- [ ] **Step 5 : Action**

Dans `src/app/actions/playlist.ts` :

```ts
export type SessionAtResult = { ok: true } | { ok: false; error: "invalid" | "forbidden" };

/**
 * Date de séance d'une playlist de club. `iso` : une date ISO 8601 complète (le client convertit la saisie locale
 * avec son propre fuseau), ou "" pour effacer.
 */
export async function setSessionAtAction(playlistId: string, iso: string): Promise<SessionAtResult> {
  const playlist = await editablePlaylist(playlistId);
  if (!playlist || !playlist.club || !isText(iso)) return { ok: false, error: "forbidden" };
  if (iso === "") {
    await setPlaylistSessionAt(db, playlist.id, null);
  } else {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return { ok: false, error: "invalid" };
    await setPlaylistSessionAt(db, playlist.id, date);
  }
  refreshPages();
  return { ok: true };
}
```

Le champ de saisie (tâche 11) envoie `new Date(valeurDuChamp).toISOString()` : `new Date("2026-12-04T20:30")` est interprété dans le fuseau du téléphone.

Ajouter un cas à `tests/integration/actionRights.test.ts` sur le modèle des autres : un membre qui n'anime pas le club reçoit `{ ok: false, error: "forbidden" }`, et une playlist personnelle aussi.

Run: `pnpm test:integration && pnpm test && pnpm typecheck`
Expected: PASS.

- [ ] **Step 6 : Commiter**

```bash
git add src drizzle tests
git commit -m "feat(playlists): date de séance facultative et choix de la séance mise en avant"
```

---

### Task 10 : Accueil

**Files:**
- Create: `src/components/home/SessionHero.tsx`, `src/components/home/SessionWhenLabel.tsx`, `src/components/home/PlaylistRail.tsx`, `src/components/home/VisitorHome.tsx`, `src/components/home/JoinClubCard.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/components/shell/PageHeader.tsx`, `src/components/shell/RootHeaderBar.tsx` (avatar ou « Se connecter »)
- Delete: `src/components/playlist/PlaylistCard.tsx` (remplacée par la tuile du rail ; vérifier ses autres usages)
- Modify: `messages/fr.json`, `messages/ar.json`
- Test: `tests/e2e/home.spec.ts`

**Interfaces:**
- Consumes : `featuredSession`, `sessionWhen` (tâche 9), `Cover`, `CoverBackdrop` (tâche 4), `Playlist.sessionAt`, `Playlist.createdByName`.
- Produces :
  - `<SessionHero playlist count canEdit />` (serveur)
  - `<SessionWhenLabel iso fallback />` (client : date relative dans le fuseau du téléphone)
  - `<PlaylistRail title playlists seeAllHref? leading? />` (serveur)

- [ ] **Step 1 : Textes**

Ajouter à `home` dans `messages/fr.json` :

```json
"otherSessions": "Autres séances",
"sing": "Chanter",
"program": "Programme",
"edit": "Modifier",
"newSession": "Nouvelle séance",
"newPlaylist": "Nouvelle playlist",
"preparedBy": "préparée par {name}",
"updatedAgo": "modifiée {when}",
"live": "En cours",
"today": "Aujourd'hui · {time}",
"tonight": "Ce soir · {time}",
"tomorrow": "Demain · {time}",
"weekday": "{day} · {time}",
"haveInvite": "J'ai un lien d'invitation",
"visitorTitle": "Les paroles pour chanter ensemble",
"visitorSearch": "Cherchez en arabe ou en arabizi",
"promise1": "Trouvez une chanson, même écrite en arabizi ou sans voyelles.",
"promise2": "Votre club prépare la séance, vous l'ouvrez en un toucher.",
"promise3": "Les paroles en grand, avec le latin si vous ne lisez pas l'arabe."
```

et dans `messages/ar.json` :

```json
"otherSessions": "جلسات أخرى",
"sing": "غنّوا",
"program": "البرنامج",
"edit": "تعديل",
"newSession": "جلسة جديدة",
"newPlaylist": "قائمة جديدة",
"preparedBy": "أعدّها {name}",
"updatedAgo": "عُدّلت {when}",
"live": "جارية الآن",
"today": "اليوم · {time}",
"tonight": "الليلة · {time}",
"tomorrow": "غدًا · {time}",
"weekday": "{day} · {time}",
"haveInvite": "عندي رابط دعوة",
"visitorTitle": "الكلمات لنغنّي معًا",
"visitorSearch": "ابحثوا بالعربية أو بالعربيزي",
"promise1": "اعثروا على أغنية، حتى لو كتبتموها بالعربيزي أو بلا تشكيل.",
"promise2": "ناديكم يحضّر الجلسة، وأنتم تفتحونها بلمسة واحدة.",
"promise3": "الكلمات بخط كبير، مع الحروف اللاتينية إن كنتم لا تقرؤون العربية."
```

« Ce soir » s'emploie à partir de 17 h, « Aujourd'hui » avant.

- [ ] **Step 2 : Date relative (client)**

`src/components/home/SessionWhenLabel.tsx` :

```tsx
"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { sessionWhen } from "@/lib/playlist/session";

/**
 * Date de séance relative, dans le fuseau du téléphone (spec § 5.5). Rendue après l'hydratation : le serveur ne
 * connaît pas ce fuseau. Avant, `fallback` (club · modifiée…) occupe la place.
 */
export function SessionWhenLabel({ iso, fallback }: { iso: string; fallback: string }) {
  const t = useTranslations("home");
  const format = useFormatter();
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    const at = new Date(iso);
    const when = sessionWhen(at, new Date());
    const time = format.dateTime(at, { hour: "2-digit", minute: "2-digit" });
    if (when.kind === "live") setLabel(t("live"));
    else if (when.kind === "today") setLabel(t(at.getHours() >= 17 ? "tonight" : "today", { time }));
    else if (when.kind === "tomorrow") setLabel(t("tomorrow", { time }));
    else if (when.kind === "weekday") setLabel(t("weekday", { day: format.dateTime(at, { weekday: "long" }), time }));
    else if (when.kind === "date") setLabel(format.dateTime(at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }));
    else setLabel(null);
  }, [iso, t, format]);

  return <>{label ?? fallback}</>;
}
```

`setState` dans un effet : si la règle `react-hooks/set-state-in-effect` du lint le refuse, la désactiver sur cette ligne avec un commentaire (la valeur dépend de l'horloge et du fuseau du client, inconnus au rendu serveur), comme le fait déjà le dépôt ailleurs (`grep -rn "set-state-in-effect" src`).

- [ ] **Step 3 : Carte de séance**

`src/components/home/SessionHero.tsx` :

```tsx
import { Pencil, Play } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Bidi } from "@/components/ui/Bidi";
import type { Playlist } from "@/types/catalog";
import { SessionWhenLabel } from "./SessionWhenLabel";

/**
 * Carte de la séance mise en avant (spec § 5.1) : dégradé de l'ambiance, filigrane « غناية », club et date,
 * Chanter (lecteur, position 1) et Programme, ou Modifier pour qui peut la modifier.
 * Le texte blanc reste dans la moitié basse, sur l'extrémité sombre du dégradé (≥ 5,9:1).
 */
export async function SessionHero({ playlist, count, canEdit }: { playlist: Playlist; count: number; canEdit: boolean }) {
  const t = await getTranslations();
  const format = await getFormatter();
  const club = playlist.club?.name ?? "";
  const updated = t("home.updatedAgo", { when: format.relativeTime(new Date(playlist.updatedAt)) });
  const fallback = `${club} · ${updated}`;

  return (
    <section aria-labelledby="session-title" className="relative flex min-h-52 flex-col overflow-hidden rounded-xl bg-(image:--gradient-hero) p-4 text-white">
      <span aria-hidden="true" className="pointer-events-none absolute end-3 top-0 font-graphic text-7xl leading-[1.3] opacity-20">
        غناية
      </span>
      <p className="relative self-start rounded-full bg-black/30 px-3 py-1 text-xs font-semibold">
        {playlist.sessionAt ? (
          <>
            <Bidi>{club}</Bidi> · <SessionWhenLabel iso={playlist.sessionAt} fallback={updated} />
          </>
        ) : (
          <Bidi>{fallback}</Bidi>
        )}
      </p>
      <div className="relative mt-auto pt-10">
        <h2 id="session-title" className="text-2xl leading-tight font-bold tracking-tight">
          <Bidi>{playlist.name}</Bidi>
        </h2>
        <p className="mt-1 text-sm opacity-95">
          {t("playlists.songCount", { count, n: String(count) })}
          {playlist.createdByName ? (
            <>
              {" · "}
              {t("home.preparedBy", { name: playlist.createdByName })}
            </>
          ) : null}
        </p>
        <div className="mt-3 flex gap-2">
          {count > 0 ? (
            <Link
              href={`/lecture/${playlist.id}/1`}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-white font-semibold text-[#17151C]"
            >
              <Play aria-hidden="true" className="size-4 rtl:-scale-x-100" />
              {t("home.sing")}
            </Link>
          ) : null}
          <Link
            href={`/playlists/${playlist.id}${canEdit ? "?edition=1" : ""}`}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 font-medium ${count > 0 ? "bg-white/20" : "flex-1 bg-white font-semibold text-[#17151C]"}`}
          >
            {canEdit ? <Pencil aria-hidden="true" className="size-4" /> : null}
            {canEdit ? t("home.edit") : t("home.program")}
          </Link>
        </div>
      </div>
    </section>
  );
}
```

`?edition=1` est le paramètre qui ouvre déjà le mode édition de la page de playlist. `text-[#17151C]` : texte d'un bouton blanc posé sur le dégradé, identique dans les deux ambiances (le noter en commentaire).

- [ ] **Step 4 : Rail**

`src/components/home/PlaylistRail.tsx` :

```tsx
import Link from "next/link";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Cover } from "@/components/ui/Cover";
import { Bidi } from "@/components/ui/Bidi";
import type { Playlist } from "@/types/catalog";

const MAX = 5;

/**
 * Rail de pochettes (spec § 5.1) : défilement horizontal en mobile, grille à partir de 768 px.
 * `leading` : une tuile en tête (« + Nouvelle séance »).
 */
export async function PlaylistRail({
  id,
  title,
  playlists,
  counts,
  seeAllHref,
  leading,
}: {
  id: string;
  title: string;
  playlists: Playlist[];
  counts: Map<string, number>;
  seeAllHref?: string;
  leading?: ReactNode;
}) {
  const t = await getTranslations();
  return (
    <section aria-labelledby={id} className="mt-6">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-md font-semibold">
          {title}
        </h2>
        {seeAllHref && playlists.length > MAX ? (
          <Link href={seeAllHref} className="-my-2.5 inline-flex min-h-11 items-center text-sm font-medium text-link">
            {t("home.seeAll")}
          </Link>
        ) : null}
      </div>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
        {leading}
        {playlists.slice(0, MAX).map((p) => (
          <li key={p.id} className="w-28 shrink-0 snap-start md:w-auto">
            <Link href={`/playlists/${p.id}`} className="group block">
              <Cover name={p.name} size="lg" className="w-full! h-auto! aspect-square" />
              <span className="mt-2 line-clamp-2 block text-sm font-medium">
                <Bidi>{p.name}</Bidi>
              </span>
              <span className="block text-xs text-ink-2">
                {p.club ? <Bidi>{p.club.name}</Bidi> : t("playlists.personal")} · {counts.get(p.id) ?? 0}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

La tuile de tête (`leading`) : un `<li>` de même largeur, avec un `Link` vers `/clubs/<slug>/playlists/nouvelle` (vérifier la route de création réelle : `grep -rn "NewPlaylistForm" src/app`) dont la pochette est un carré `bg-card` à bord pointillé (`border-2 border-dashed border-line`) avec un `+` centré. Il n'existe pas de page de création : une playlist de club se crée avec `NewPlaylistForm` sur la page du club. La tuile « Nouvelle séance » mène donc à `/clubs/<slug>#nouvelle-playlist` (ajouter cet `id` au formulaire de `NewPlaylistForm`). Pour « Nouvelle playlist » (personnelle), chercher où s'en crée une aujourd'hui (`grep -rn "createPlaylist" src/app`) ; s'il n'y a pas d'écran de création, ne pas afficher cette tuile.

- [ ] **Step 5 : Page d'accueil**

Réécrire `src/app/page.tsx` :

- Visiteur : `<VisitorHome />` (`src/components/home/VisitorHome.tsx`) : « غناية » en `font-graphic text-gradient text-7xl`, `t("home.visitorTitle")`, `t("home.meaning")`, la barre de recherche (placeholder `home.visitorSearch`), les trois promesses dans des cartes `bg-card rounded-lg` numérotées sur une pastille `Cover` (`name` = « 1 », « 2 », « 3 » pour varier les dégradés).
- Connecté :
  1. `SearchBar` (tâche 12 la transforme en lien vers `/recherche`) ;
  2. si `featuredSession(clubPlaylists, new Date())` existe : `<SessionHero playlist={featured} count={…} canEdit={canEditPlaylist(user, featured)} />` ; sinon `<JoinClubCard isAnimator={user.isAnimator} />` (texte `home.noClubTitle`, `home.noClubBody` ou `noClubBodyAnimator`, bouton `home.haveInvite` vers `/clubs`, et `home.createClub` en secondaire pour un animateur) ;
  3. `<PlaylistRail id="home-sessions" title={t("home.otherSessions")} playlists={autres} … leading={animateur ? tuileNouvelleSéance : undefined} seeAllHref="/clubs" />` si `autres.length > 0` ou animateur ;
  4. `<PlaylistRail id="home-playlists" title={t("home.playlists")} playlists={personal} seeAllHref="/playlists" leading={personal.length === 0 ? tuileNouvellePlaylist : undefined} />`.

Les nombres de chansons : `readerPositionsOf(playlist).size` comme l'ancienne `PlaylistCard`, calculés une fois pour toutes les playlists (`Promise.all`) et passés dans une `Map`. `canEditPlaylist` vient de `@/lib/auth/permissions`. `featuredSession` reçoit `new Date()` : la page est rendue à la demande (elle lit la session), il n'y a pas de cache de date à craindre.

`RootHeaderBar` reçoit en enfant, pour un connecté, un lien avatar vers `/moi` (`Avatar` de `src/components/ui/Avatar.tsx`, `aria-label` = `t("nav.me")`), et pour un visiteur un lien « Se connecter » (`home.signIn`) vers `/connexion?retour=/`. `PageHeader variant="root"` récupère l'utilisateur avec `getCurrentUser()` pour choisir.

Supprimer `PlaylistCard.tsx` si `grep -rn "PlaylistCard" src` ne montre plus que l'accueil ; sinon, la garder pour les listes (`/playlists`, `/clubs`) et la restyler : pochette `Cover size="md"`, carte `rounded-lg bg-card`, bouton « Lire » en `rounded-full`.

- [ ] **Step 6 : Test de bout en bout**

`tests/e2e/home.spec.ts` :

```ts
import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

test("un membre chante la séance mise en avant en un toucher", async ({ page }) => {
  await signIn(page, "leila@example.com", "/");
  const hero = page.getByRole("region", { name: /Séance/ }).first();
  await expect(hero).toBeVisible();
  await hero.getByRole("link", { name: "Chanter" }).click();
  await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible();
});

test("un visiteur voit la recherche et l'invitation à se connecter", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Les paroles pour chanter ensemble" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
});
```

La carte est une région étiquetée par le nom de la playlist (`aria-labelledby`). Leïla est membre des Jasmins (`DEMO_MEMBERSHIPS`, dans `scripts/demo/demoData.ts`), dont les séances de démonstration sont « Séance du jeudi », « Soirée de printemps » et « Séance de décembre » (vide) : l'attente `/Séance/` les couvre. Si la playlist mise en avant est vide, « Chanter » est absent : le test date alors d'abord « Séance du jeudi » (comme à la tâche 11) pour la mettre en avant.

Run: `pnpm test:e2e tests/e2e/home.spec.ts`
Expected: PASS. Puis toute la suite e2e : corriger les tests qui cliquaient sur l'ancien bouton « Lire » des cartes de l'accueil (ils cliquent désormais sur la carte de séance ou sur la tuile).

- [ ] **Step 7 : Vérifier et commiter**

Run: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e`
Expected: PASS. Vérifier à l'œil `/` pour Leïla, Sami, Nour et un visiteur (comptes de `pnpm seed:demo`), en FR et en AR, à 375 et 1280 px.

```bash
git add src messages tests
git commit -m "feat(accueil): carte de séance, rails de pochettes, accueil visiteur"
```

---

### Task 11 : Saisie de la date de séance, et en-tête de la playlist

**Files:**
- Create: `src/components/playlist/SessionAtField.tsx`
- Modify: `src/components/playlist/PlaylistEditor.tsx` (champ sous le nom, playlists de club seulement)
- Modify: `src/app/playlists/[id]/page.tsx` (en-tête en `CoverBackdrop`, date)
- Modify: `messages/fr.json`, `messages/ar.json`
- Test: `tests/e2e/playlists.spec.ts`

**Interfaces:**
- Consumes : `setSessionAtAction(playlistId, iso)` (tâche 9), `SessionWhenLabel` (tâche 10), `CoverBackdrop` (tâche 4).

- [ ] **Step 1 : Textes**

`playlistPage.editor` dans `messages/fr.json` : `"sessionAt": "Date de la séance"`, `"sessionAtOptional": "(facultatif)"`, `"sessionAtHint": "Elle s'affiche sur l'accueil des membres : « Ce soir », « Demain », « Jeudi »."`, `"sessionAtClear": "Effacer la date"`, `"sessionAtSaved": "Date de la séance enregistrée."`, `"sessionAtCleared": "Date de la séance effacée."`, `"sessionAtInvalid": "Cette date n'est pas valide."`.

`messages/ar.json` : `"sessionAt": "تاريخ الجلسة"`, `"sessionAtOptional": "(اختياري)"`, `"sessionAtHint": "يظهر في الصفحة الرئيسية للأعضاء: «الليلة»، «غدًا»، «الخميس»."`, `"sessionAtClear": "مسح التاريخ"`, `"sessionAtSaved": "حُفظ تاريخ الجلسة."`, `"sessionAtCleared": "مُسح تاريخ الجلسة."`, `"sessionAtInvalid": "هذا التاريخ غير صالح."`.

- [ ] **Step 2 : Le champ**

`src/components/playlist/SessionAtField.tsx` :

```tsx
"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { setSessionAtAction } from "@/app/actions/playlist";
import { FIELD, FIELD_HINT, LABEL } from "@/components/ui/styles";

/** `2026-12-04T19:30:00Z` → `2026-12-04T20:30` (heure locale), la valeur d'un <input type="datetime-local">. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Date de séance facultative (spec § 5.5) : enregistrée quand le champ change ou est effacé. */
export function SessionAtField({ playlistId, sessionAt, onAnnounce }: { playlistId: string; sessionAt: string | null; onAnnounce: (text: string) => void }) {
  const t = useTranslations("playlistPage.editor");
  const id = useId();
  const [value, setValue] = useState(toLocalInput(sessionAt));
  const [error, setError] = useState(false);

  async function save(next: string) {
    setValue(next);
    // new Date("2026-12-04T20:30") est lu dans le fuseau du téléphone : l'heure saisie est l'heure locale.
    const result = await setSessionAtAction(playlistId, next ? new Date(next).toISOString() : "");
    setError(!result.ok);
    if (result.ok) onAnnounce(t(next ? "sessionAtSaved" : "sessionAtCleared"));
  }

  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {t("sessionAt")} <span className="font-normal text-ink-2">{t("sessionAtOptional")}</span>
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id={id}
          type="datetime-local"
          value={value}
          onChange={(e) => save(e.target.value)}
          aria-invalid={error || undefined}
          aria-describedby={`${id}-hint`}
          className={FIELD}
        />
        {value ? (
          <button type="button" onClick={() => save("")} className="min-h-11 shrink-0 rounded-full px-4 text-sm font-medium text-link">
            {t("sessionAtClear")}
          </button>
        ) : null}
      </div>
      <p id={`${id}-hint`} className={FIELD_HINT}>
        {error ? t("sessionAtInvalid") : t("sessionAtHint")}
      </p>
    </div>
  );
}
```

Dans `PlaylistEditor.tsx`, ajouter les props `isClub: boolean` et `sessionAt: string | null`, et sous le champ du nom : `{isClub ? <SessionAtField playlistId={playlistId} sessionAt={sessionAt} onAnnounce={setAnnouncement} /> : null}` (l'éditeur a déjà une zone `announcement` en `aria-live`). Passer ces props depuis `src/app/playlists/[id]/page.tsx` (`isClub={playlist.club !== null}`, `sessionAt={playlist.sessionAt}`).

- [ ] **Step 3 : En-tête de la playlist**

Dans `src/app/playlists/[id]/page.tsx`, remplacer l'en-tête par un `CoverBackdrop name={playlist.name} className="rounded-xl p-4 min-h-40 flex flex-col"` qui contient : l'étiquette (club, et `SessionWhenLabel` si `sessionAt`), le `h1` (nom, `text-2xl font-bold`), puis, sous le bloc, la rangée d'actions existante (Lire → libellé `home.sing`, « Copier dans mes playlists », Modifier) en `rounded-full`. Les lignes de la liste reçoivent une mini-pochette `Cover size="sm"` du titre de la chanson ; la note de l'animateur passe en `text-accent` (vérifier son contraste : `--color-accent-primary` sur la carte est ≥ 4,5:1 en clair ; en sombre, utiliser `text-link`, qui l'est aussi).

- [ ] **Step 4 : Test de bout en bout**

Ajouter à `tests/e2e/playlists.spec.ts` :

```ts
test("l'animateur date la séance, et la date apparaît sur l'accueil d'un membre", async ({ page, browser }) => {
  await signIn(page, "sami@example.com", "/");
  await page.getByRole("link", { name: /Séance du jeudi/ }).first().click();
  await page.getByRole("link", { name: "Modifier" }).click();
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  await page.getByLabel(/Date de la séance/).fill(`${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T20:30`);
  await expect(page.getByText("Date de la séance enregistrée.")).toBeAttached();

  const other = await browser.newContext({ timezoneId: "Africa/Tunis" });
  const member = await other.newPage();
  await signIn(member, "leila@example.com", "/");
  await expect(member.getByText(/Demain · 20:30/)).toBeVisible();
  await other.close();
});
```

Le contexte de Sami doit aussi être en `Africa/Tunis` pour que 20:30 soit la même heure : lancer ce test avec `test.use({ timezoneId: "Africa/Tunis" })` en tête du `describe` ou du fichier. « Séance du jeudi » appartient aux Jasmins ; Sami l’anime et Leïla en est membre (`DEMO_MEMBERSHIPS`, dans `scripts/demo/demoData.ts`).

Run: `pnpm test:e2e tests/e2e/playlists.spec.ts`
Expected: PASS.

- [ ] **Step 5 : Commiter**

```bash
git add src messages tests
git commit -m "feat(playlists): l'animateur date la séance ; en-tête de playlist en pochette"
```

---

### Task 12 : Recherche en direct

**Files:**
- Create: `src/components/search/LiveSearchField.tsx`, `src/components/search/RecentSearches.tsx`
- Modify: `src/components/search/SearchBar.tsx` (variante lien pour l'accueil)
- Modify: `src/app/recherche/page.tsx` (champ en direct, intro avec récentes, états vides avec glyphe)
- Modify: `src/components/search/SongResultItem.tsx` (pochette)
- Modify: `messages/fr.json`, `messages/ar.json`
- Test: `tests/unit/search/recentSearches.test.ts`, `tests/e2e/search.spec.ts`

**Interfaces:**
- Produces :
  - `pushRecent(list: string[], query: string): string[]` (5 au plus, sans doublon, la plus récente en tête), exportée de `RecentSearches.tsx` via un module pur `src/lib/search/recent.ts`
  - `<LiveSearchField defaultValue autoFocus />` (client)
  - `<SearchBar href />` : sur l'accueil, un lien stylé en champ vers `/recherche`

- [ ] **Step 1 : Test du module pur**

`tests/unit/search/recentSearches.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import { pushRecent, RECENT_MAX } from "@/lib/search/recent";

describe("pushRecent", () => {
  it("met la requête en tête, sans doublon (casse et espaces ignorés)", () => {
    expect(pushRecent(["ya lalla", "3la nar"], "  3LA NAR ")).toEqual(["3LA NAR", "ya lalla"]);
  });

  it("garde 5 recherches au plus", () => {
    expect(pushRecent(["a1", "a2", "a3", "a4", "a5"], "b1")).toEqual(["b1", "a1", "a2", "a3", "a4"]);
    expect(RECENT_MAX).toBe(5);
  });

  it("ignore une requête vide", () => {
    expect(pushRecent(["x"], "   ")).toEqual(["x"]);
  });
});
```

Run: `pnpm test tests/unit/search/recentSearches.test.ts`
Expected: FAIL.

- [ ] **Step 2 : Module pur**

`src/lib/search/recent.ts` :

```ts
/** Recherches récentes (spec § 6.1), gardées dans le navigateur. */
export const RECENT_MAX = 5;
export const RECENT_KEY = "ghnaya.search.recent";

const key = (q: string) => q.trim().replace(/\s+/g, " ").toLocaleLowerCase();

export function pushRecent(list: string[], query: string): string[] {
  const q = query.trim().replace(/\s+/g, " ");
  if (!q) return list;
  return [q, ...list.filter((item) => key(item) !== key(q))].slice(0, RECENT_MAX);
}
```

Run: `pnpm test tests/unit/search/recentSearches.test.ts`
Expected: PASS.

- [ ] **Step 3 : Champ en direct**

Lire dans `node_modules/next/dist/docs/` le guide de `useRouter` (`replace`, option `scroll`) et de `next/form`. `src/components/search/LiveSearchField.tsx` :

```tsx
"use client";

import Form from "next/form";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { pushRecent, RECENT_KEY } from "@/lib/search/recent";
import { searchHref } from "@/lib/search/searchParams";

const DEBOUNCE_MS = 300;

/**
 * Champ de recherche qui met à jour les résultats pendant la frappe (spec § 6.1) : 300 ms après la dernière
 * frappe, l'adresse est remplacée (?q=), sans entrée d'historique. Sans JavaScript, c'est le formulaire GET habituel.
 * La requête retenue (validée, ou laissée 2 s) rejoint les recherches récentes.
 */
export function LiveSearchField({ defaultValue, autoFocus }: { defaultValue: string; autoFocus: boolean }) {
  const t = useTranslations("search");
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function remember(q: string) {
    try {
      const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[];
      localStorage.setItem(RECENT_KEY, JSON.stringify(pushRecent(Array.isArray(list) ? list : [], q)));
    } catch {
      // Stockage indisponible (navigation privée) : pas de récentes, la recherche marche quand même.
    }
  }

  function onChange(next: string) {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      startTransition(() => router.replace(searchHref({ q: next }), { scroll: false }));
    }, DEBOUNCE_MS);
  }

  return (
    <Form
      action="/recherche"
      role="search"
      onSubmit={() => remember(value)}
      className="flex h-14 items-stretch gap-1 rounded-md bg-card p-1 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus"
    >
      <label htmlFor="search-q" className="sr-only">
        {t("label")}
      </label>
      <input
        id="search-q"
        type="search"
        name="q"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => remember(value)}
        placeholder={t("placeholder")}
        dir="auto"
        autoComplete="off"
        enterKeyHint="search"
        autoFocus={autoFocus}
        className="min-w-0 flex-1 rounded-md bg-transparent px-3 text-lg text-ink placeholder:text-ink-3 focus-visible:outline-none"
      />
    </Form>
  );
}
```

Le filtre de dialecte : `searchHref({ q: next })` le perdrait. Passer `dialect` en prop (lu dans `parseSearchParams` par la page) et appeler `searchHref({ q: next, dialect })`. Le bouton « Chercher » disparaît visuellement mais garder un `<button type="submit" className="sr-only">` pour la validation au clavier sans JavaScript.

`router.replace` déclenche le `Suspense` existant de la page (clé `searchHref(...)`) : le squelette s'affiche pendant le chargement, comme aujourd'hui.

- [ ] **Step 4 : Récentes, intro et états vides**

`src/components/search/RecentSearches.tsx` (client) : lit `RECENT_KEY` après le montage, affiche jusqu'à 5 liens `searchHref({ q })` précédés d'une icône `History`, chacun avec un bouton `X` (`aria-label` = `t("search.removeRecent", { query })`) qui réécrit la liste. Rien si la liste est vide.

Dans `src/app/recherche/page.tsx` :
- remplacer `<SearchBar defaultValue autoFocus />` par `<LiveSearchField defaultValue={params.q} autoFocus={!hasQuery} dialect={params.dialect} />` ;
- `SearchIntro` : l'aide `search.hint`, puis `<RecentSearches />`, puis les exemples (inchangés, en pastilles `rounded-full bg-card`) ;
- dans les trois `EmptyState` des résultats vides, passer `glyph="؟"`.

`SearchBar.tsx` devient la version de l'accueil : un `Link` vers `/recherche`, stylé comme le champ (`h-14 rounded-md bg-card px-4 text-ink-3`, icône `Search`), avec le texte du placeholder. Le focus est donné par `autoFocus` sur la page de recherche.

Textes (`search`) : FR `"hint": "Arabe ou arabizi, avec ou sans voyelles : écrivez comme vous voulez."`, `"recent": "Récentes"`, `"removeRecent": "Retirer « {query} » des recherches récentes"`, `"tryLabel": "Essayez"` ; AR `"hint": "بالعربية أو بالعربيزي، بالتشكيل أو بدونه: اكتبوا كما تريدون."`, `"recent": "عمليات البحث الأخيرة"`, `"removeRecent": "إزالة «{query}» من عمليات البحث الأخيرة"`, `"tryLabel": "جرّبوا"`. Si `search.examples` existe déjà avec le même sens que `tryLabel`, le réutiliser et ne pas ajouter `tryLabel`.

Dans `SongResultItem.tsx`, ajouter en tête de ligne `<Cover name={hit.titleAr ?? hit.titleLatin ?? ""} size="md" />` et passer la carte en `rounded-lg bg-card` sans bordure.

- [ ] **Step 5 : Test de bout en bout**

Ajouter à `tests/e2e/search.spec.ts` :

```ts
test("les résultats arrivent pendant la frappe, sans valider", async ({ page }) => {
  await page.goto("/recherche");
  await page.getByRole("searchbox").pressSequentially("habay", { delay: 50 });
  await expect(page).toHaveURL(/\?q=habay/);
  await expect(page.getByRole("link", { name: /Habaytak/ }).first()).toBeVisible();
});

test("une recherche validée apparaît dans les récentes", async ({ page }) => {
  await page.goto("/recherche");
  await page.getByRole("searchbox").fill("3la nar");
  await page.getByRole("searchbox").press("Enter");
  await page.goto("/recherche");
  await expect(page.getByRole("link", { name: "3la nar" }).first()).toBeVisible();
});
```

(La seconde attente peut trouver le lien d'exemple « 3la nar » : vérifier plutôt dans la liste des récentes, `page.getByRole("list", { name: "Récentes" })`, en donnant `aria-labelledby` à la liste.)

Run: `pnpm test:e2e tests/e2e/search.spec.ts`
Expected: PASS.

- [ ] **Step 6 : Commiter**

Run: `pnpm typecheck && pnpm lint && pnpm test`

```bash
git add src messages tests
git commit -m "feat(recherche): résultats pendant la frappe, recherches récentes, pochettes"
```

---

### Task 13 : Page chanson

**Files:**
- Create: `src/components/song/SongHero.tsx`, `src/components/song/StickySongBar.tsx`, `src/components/song/ShareButton.tsx`
- Modify: `src/app/chanson/[id]/page.tsx`
- Modify: `src/components/lyrics/TranslitToggle.tsx` (pilule)
- Modify: `messages/fr.json`, `messages/ar.json`
- Test: `tests/e2e/song.spec.ts` (nouveau)

**Interfaces:**
- Consumes : `useToast` de `src/components/ui/Toast.tsx` (lire son API exportée avant d'écrire `ShareButton`).
- Produces : `<ShareButton title url />`, `<StickySongBar targetId title subtitle coverName readHref />`.

- [ ] **Step 1 : Textes**

`song` : FR `"share": "Partager"`, `"linkCopied": "Lien copié."`, `"sing": "Chanter"`, `"more": "Plus d'actions"` ; AR `"share": "مشاركة"`, `"linkCopied": "نُسخ الرابط."`, `"sing": "غنّوا"`, `"more": "إجراءات أخرى"`.

- [ ] **Step 2 : Bouton Partager**

```tsx
"use client";

import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ui/Toast";

/** Partage natif du téléphone ; sinon, copie du lien et toast (spec § 6.2). Le partage annulé n'est pas une erreur. */
export function ShareButton({ title }: { title: string }) {
  const t = useTranslations("song");
  const toast = useToast();

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // Partage annulé par la personne : rien à signaler.
      }
      return;
    }
    await navigator.clipboard.writeText(url);
    toast(t("linkCopied"));
  }

  return (
    <button type="button" onClick={share} aria-label={t("share")} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-ink hover:bg-well">
      <Share2 aria-hidden="true" className="size-5" />
    </button>
  );
}
```

`useToast()` renvoie directement la fonction d'affichage, `(message, tone?) => void`. Le partage et le presse-papiers exigent HTTPS sur téléphone : tester avec `pnpm dev:https` (mémoire du projet).

- [ ] **Step 3 : En-tête et barre compacte**

`SongHero.tsx` (serveur) : un bloc `relative -mx-4 -mt-4 min-h-56 rounded-b-xl p-4` dont le fond est `--cover-n` de la chanson **fondu dans la page** (deux couches : `backgroundImage: \`linear-gradient(transparent 40%, var(--color-bg-primary)), var(--cover-${n})\``), avec : le titre arabe en `font-graphic text-5xl leading-[1.3] text-white` (`lang="ar" dir="rtl"`, aligné à la fin), le titre latin en `text-2xl font-bold` (couleur `text-ink`, posé sur la partie fondue). Sans titre arabe : le titre latin seul en `text-3xl font-bold`. Le `h1` regroupe les deux titres, comme aujourd'hui. Sous le bloc : `ArtistNames` et la pastille de dialecte, puis la rangée d'actions `<Link href=lecture className="… flex-1 rounded-full bg-accent text-accent-ink">{t("song.sing")}</Link>`, `AddToPlaylistButton` (icône seule, rond), `ShareButton`.

`StickySongBar.tsx` (client) : observe l'élément `#song-actions` (la rangée d'actions) avec un `IntersectionObserver` ; quand il sort de l'écran par le haut, affiche une barre `fixed inset-x-0 top-0 z-30 border-b border-line-subtle bg-page/95 backdrop-blur` (sous la barre d'onglets à partir de 768 px : `md:top-(--size-tabbar)`), avec `Cover size="sm"`, titre et artiste sur deux lignes, et « Chanter ». La barre est `aria-hidden` et `inert` tant qu'elle est masquée, et ne vole jamais le focus.

Le menu ⋯ de l'en-tête (spec § 6.2) : un `<details>` dont le `<summary>` est un bouton rond étiqueté `t("song.more")`, qui ouvre une petite carte `rounded-lg bg-card shadow-md` avec les deux liens existants « Proposer une correction » et « Signaler » (mêmes `href` que le pied de page, qui reste).

Le bouton de mode d'écriture : dans `TranslitToggle.tsx`, tonalité `page`, `box` devient `rounded-full bg-card p-1` et chaque option `rounded-full`.

- [ ] **Step 4 : Test de bout en bout**

`tests/e2e/song.spec.ts` :

```ts
import { expect, test } from "@playwright/test";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("la page chanson montre Chanter, garde l'action en défilant, et copie le lien", async ({ page }) => {
  await page.goto("/recherche?q=habaytak");
  await page.getByRole("link", { name: /Habaytak/ }).first().click();
  await expect(page.getByRole("link", { name: "Chanter" }).first()).toBeVisible();

  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
  });
  await page.getByRole("button", { name: "Partager" }).click();
  await expect(page.getByText("Lien copié.")).toBeVisible();

  await page.mouse.wheel(0, 2000);
  await expect(page.getByRole("link", { name: "Chanter" }).last()).toBeInViewport();
});
```

Run: `pnpm test:e2e tests/e2e/song.spec.ts`
Expected: PASS.

- [ ] **Step 5 : Commiter**

Run: `pnpm typecheck && pnpm lint && pnpm test`

```bash
git add src messages tests
git commit -m "feat(chanson): en-tête en pochette, barre compacte, partage"
```

---

### Task 14 : Lecteur de séance

**Files:**
- Create: `src/components/reader/ReaderProgress.tsx`, `src/components/reader/UpNext.tsx`
- Create: `src/lib/reader/progress.ts`
- Modify: `src/components/reader/ReaderShell.tsx`
- Modify: `messages/fr.json`, `messages/ar.json`
- Test: `tests/unit/reader/progress.test.ts`, `tests/e2e/playlists.spec.ts`

**Interfaces:**
- Consumes : tokens `--reader-glow`, `--reader-on-accent`, `bg-reader-accent`, `text-reader-on-accent` (tâches 1 et 5).
- Produces : `progressSegments(total: number): "segments" | "bar"` (`SEGMENTS_MAX = 20`).

- [ ] **Step 1 : Test**

`tests/unit/reader/progress.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import { progressSegments, SEGMENTS_MAX } from "@/lib/reader/progress";

describe("progressSegments (spec § 7)", () => {
  it("un segment par chanson jusqu'à 20, une barre au-delà", () => {
    expect(SEGMENTS_MAX).toBe(20);
    expect(progressSegments(12)).toBe("segments");
    expect(progressSegments(20)).toBe("segments");
    expect(progressSegments(21)).toBe("bar");
  });
});
```

Run: `pnpm test tests/unit/reader/progress.test.ts` → FAIL. Puis `src/lib/reader/progress.ts` :

```ts
/** Au-delà de 20 chansons, les segments deviennent trop fins : une barre continue les remplace. */
export const SEGMENTS_MAX = 20;
export const progressSegments = (total: number): "segments" | "bar" => (total <= SEGMENTS_MAX ? "segments" : "bar");
```

Run: PASS.

- [ ] **Step 2 : Progression et « À suivre »**

`ReaderProgress.tsx` :

```tsx
import { progressSegments } from "@/lib/reader/progress";

/** Progression dans la playlist, décorative (la position « 3 / 12 » est déjà dite en texte). */
export function ReaderProgress({ index, total }: { index: number; total: number }) {
  if (total < 2) return null;
  if (progressSegments(total) === "bar") {
    return (
      <div aria-hidden="true" className="mx-auto mt-2 h-1 max-w-reader overflow-hidden rounded-full bg-reader-control">
        <div className="h-full bg-reader-accent" style={{ width: `${((index + 1) / total) * 100}%` }} />
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="mx-auto mt-2 flex max-w-reader gap-0.5">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1 flex-1 rounded-full ${i <= index ? "bg-reader-accent" : "bg-reader-control"}`} />
      ))}
    </div>
  );
}
```

`UpNext.tsx` :

```tsx
import { useTranslations } from "next-intl";
import { Cover } from "@/components/ui/Cover";
import { scriptAttrs } from "@/lib/text/scriptAttrs";

/** Chanson suivante, au-dessus des contrôles (spec § 7). Toucher la carte passe à la suivante. */
export function UpNext({ title, position, total, onNext }: { title: string; position: number; total: number; onNext: () => void }) {
  const t = useTranslations("reader");
  return (
    <button type="button" onClick={onNext} className="mx-auto flex w-full max-w-reader items-center gap-3 rounded-lg bg-reader-control px-3 py-2 text-start text-reader-control-ink">
      <Cover name={title} size="xs" />
      <span className="min-w-0">
        <span {...scriptAttrs(title)} className="block truncate text-sm font-medium">{title}</span>
        <span className="block text-xs text-reader-ink-2">{t("upNext", { position: String(position), total: String(total) })}</span>
      </span>
    </button>
  );
}
```

Textes `reader` : FR `"upNext": "À suivre · {position} / {total}"`, `"endWord": "يعيشك"` ; AR `"upNext": "التالية · {position} / {total}"`, `"endWord": "يعيشك"`.

- [ ] **Step 3 : Brancher dans `ReaderShell`**

Dans `ReaderShell.tsx` :
- sur le conteneur `data-reader`, ajouter un fond de lueur décoratif : un `<div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-(image:--reader-glow)" />` en premier enfant (hors de la zone des paroles, qui commence plus bas ; le dégradé est transparent au-delà de 70 %) ;
- sous le bloc titre de l'en-tête (avant la note) : `{playlist ? <ReaderProgress index={index} total={total} /> : null}` ;
- juste avant la barre de contrôles, dans le même bloc qui s'efface (`hideWhenIdle` et `hiddenProps`) : `{playlist && !ended && index < total - 1 ? <UpNext title={entries[index + 1].song.titleAr ?? entries[index + 1].song.titleLatin ?? ""} position={index + 2} total={total} onNext={next} /> : null}` ;
- le bouton « Chanson suivante » : `bg-reader-accent text-reader-on-accent` au lieu de la classe `CONTROL` de fond (garder la taille et le focus) ;
- écran de fin : au-dessus du titre `endTitle`, `<span aria-hidden="true" className="font-graphic text-7xl leading-[1.3] text-gradient">{t("endWord")}</span>`. Le titre et le texte de fin ne changent pas.

Aucune autre logique du lecteur ne change (glissement, veille, préférences, note, adresse, annonces).

- [ ] **Step 4 : Vérifier**

Ajouter à `tests/e2e/playlists.spec.ts`, dans le premier test après l'ouverture du lecteur : `await expect(page.getByRole("button", { name: /À suivre/ })).toHaveCount(0);` sur la dernière chanson (position 5 / 5), puis après « Chanson précédente » : `await expect(page.getByRole("button", { name: /À suivre · 5 \/ 5/ })).toBeVisible();`.

Run: `pnpm test && pnpm test:e2e tests/e2e/playlists.spec.ts && pnpm typecheck && pnpm lint`
Expected: PASS. À l'œil : le lecteur en B1 et en B2, sombre et clair, paroles parfaitement lisibles, lueur seulement en haut.

- [ ] **Step 5 : Commiter**

```bash
git add src messages tests
git commit -m "feat(lecteur): couleurs d'ambiance, progression, chanson suivante, fin en Reem Kufi"
```

---

### Task 15 : Écrans restants et écran large

**Files:**
- Modify: `src/app/clubs/[slug]/layout.tsx`, `src/app/clubs/[slug]/page.tsx` (en-tête en pochette, membres, séances en rail)
- Modify: `src/app/clubs/(liste)/page.tsx`, `src/app/playlists/(liste)/page.tsx` (tuiles)
- Modify: `src/app/moi/page.tsx`, `src/components/me/MenuList.tsx` (cartes groupées)
- Modify: `src/app/connexion/page.tsx`, `src/components/auth/SignInLayout.tsx`
- Modify: `src/components/moderation/*.tsx`, `src/app/moderation/**` (formes, pastilles)
- Modify: `src/app/not-found.tsx`, `src/app/error.tsx`, `src/app/global-error.tsx`, `src/components/system/*.tsx`
- Modify: `src/components/ui/Avatar.tsx` (pochette en dégradé)

Rien de neuf en logique : chaque écran garde ses parcours, ses textes et ses tests. Les changements suivent la spec § 8 et la maquette `section6-autres-ecrans.html`.

- [ ] **Step 1 : Club** — l'en-tête du layout devient un `CoverBackdrop` (nom du club en `text-2xl font-bold`, « Club · {n} membres » au-dessus). La page du club affiche les avatars (3 et un compteur) puis les séances en `PlaylistRail` (avec la tuile « + Nouvelle » pour un animateur), puis le lien d'invitation existant en bouton `rounded-full bg-card`.
- [ ] **Step 2 : Listes** — `/clubs` et `/playlists` : les cartes prennent `Cover size="md"`, `rounded-lg bg-card` sans bordure.
- [ ] **Step 3 : Moi** — `MenuList` rend chaque groupe dans une carte `rounded-lg bg-card` avec des séparateurs `border-line-subtle` ; l'en-tête du profil montre l'`Avatar` (dégradé de `Cover` avec l'initiale en Readex Pro 600, pas en Reem Kufi), le nom en `text-xl font-bold` et le club en `text-ink-2`.
- [ ] **Step 4 : Connexion et erreurs** — `SignInLayout` : « غناية » en `font-graphic text-gradient text-6xl` au-dessus du titre. 404 : `EmptyState` avec `glyph="؟"`. Erreur : `glyph="عذرًا"` (« désolé »).
- [ ] **Step 5 : Modération** — boutons et pastilles en `rounded-full`, cartes en `rounded-lg bg-card`. Les marques d'ajout et de suppression de `DiffView` gardent leur barré et leurs libellés ; vérifier leurs couleurs sur `bg-card` dans les 4 combinaisons (ajouter les couples au test de contrastes si `DiffView` utilise des tokens qui n'y sont pas).
- [ ] **Step 6 : Écran large** — à 1280 px, vérifier chaque écran : colonne centrale, rails en grille, barre d'onglets en haut avec le logo. Corriger ce qui déborde.
- [ ] **Step 7 : Vérifier et commiter**

Run: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:integration && pnpm test:e2e`
Expected: PASS.

```bash
git add src tests
git commit -m "feat(design): clubs, listes, Moi, connexion, modération et erreurs en style Scène"
```

---

### Task 16 : Revue de design, captures et documentation

**Files:**
- Create: `scripts/screenshots-scene.ts` (captures scriptées)
- Modify: `.design/ghnaya/DESIGN_BRIEF.md` (bandeau « remplacé par la spec du 29/11 »)
- Create: `.design/ghnaya/DESIGN_REVIEW_SCENE.md`
- Modify: `README.md` (section « Design »)

- [ ] **Step 1 : Captures** — écrire `scripts/screenshots-scene.ts` avec Playwright (`chromium.launch()`), sur le serveur local et les comptes de `seed:demo` : pour chaque écran clé (accueil membre, animateur, sans club, visiteur ; recherche vide, avec résultats, sans résultat ; chanson ; lecteur ; club ; playlist ; édition ; Moi ; Apparence ; modération), en FR et en AR, à 375 et 1280 px, et dans les 4 combinaisons (en posant le cookie `ghnaya-apparence` avant la navigation : `context.addCookies([{ name: "ghnaya-apparence", value: "sidi_bou_said.dark", url: "http://localhost:3000" }])`). Sortie : `.design/ghnaya/screenshots/scene-<écran>-<fr|ar>-<ambiance>-<mode>-<largeur>.png`. Lancer avec `tsx scripts/screenshots-scene.ts`.
- [ ] **Step 2 : Revue** — invoquer le skill `design-review` sur ces captures et la spec ; consigner les constats dans `.design/ghnaya/DESIGN_REVIEW_SCENE.md` (à corriger / ensuite / possible) et corriger les « à corriger » dans des commits `fix(design): …`.
- [ ] **Step 3 : Accessibilité** — parcours au clavier de l'accueil, de la recherche, de la chanson et du lecteur ; VoiceOver sur iPhone (`pnpm dev:https`) pour l'accueil et Apparence ; zoom du texte à 200 % sur l'accueil et la page chanson. Consigner dans la même revue.
- [ ] **Step 4 : Téléphones réels** — sur un iPhone (Safari) et un Android : Reem Kufi en dégradé (pas de rectangle coloré à la place du texte), Readex Pro en arabe, partage natif, aucun flash d'ambiance au chargement.
- [ ] **Step 5 : Documentation** — bandeau en tête de `.design/ghnaya/DESIGN_BRIEF.md` : « Remplacé le 29/11/2026 par `docs/superpowers/specs/2026-11-29-refonte-design-scene-design.md`. Conservé comme historique. » ; une ligne dans `README.md` qui pointe vers la spec et la revue.
- [ ] **Step 6 : Commiter**

```bash
git add scripts .design README.md
git commit -m "docs(design): revue de la refonte Scène, captures des 4 combinaisons"
```
