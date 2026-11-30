import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, parseColor } from "./support/contrast";
import { readTokenScopes, type TokenScope } from "./support/tokens";

/**
 * Contrastes des tokens (brief, « Exigences d'accessibilité », WCAG 2.2 AA) :
 * texte ≥ 4,5:1, composants et éléments graphiques ≥ 3:1, paroles ≥ 7:1.
 * Chaque couple vient d'un usage réel des composants (classes Tailwind entre parenthèses).
 */
const css = readFileSync(path.resolve(__dirname, "../../../src/app/design-tokens.css"), "utf8");
const scopes = readTokenScopes(css);

const TEXT = 4.5;
const GRAPHIC = 3;
const LYRICS = 7;

type Pair = [foreground: string, background: string, minimum: number, usage: string];

/** Un test par couple, avec le ratio mesuré dans le message d'échec. */
function checkPairs(scope: TokenScope, pairs: Pair[]) {
  it.each(pairs)("%s sur %s ≥ %s:1 (%s)", (fg, bg, minimum) => {
    const ratio = contrastRatio(scope[fg], scope[bg]);
    expect(ratio, `${fg} ${scope[fg]} sur ${bg} ${scope[bg]} : ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimum);
  });
}

const SURFACES = ["--color-bg-primary", "--color-bg-secondary", "--color-bg-tertiary"];

const APP_PAIRS: Pair[] = [
  ...SURFACES.flatMap((bg): Pair[] => [
    ["--color-text-primary", bg, TEXT, "texte (text-ink)"],
    ["--color-text-secondary", bg, TEXT, "texte secondaire (text-ink-2)"],
    ["--color-text-tertiary", bg, TEXT, "métadonnées, placeholders (text-ink-3)"],
    ["--color-text-link", bg, TEXT, "liens (text-link)"],
    ["--color-border-primary", bg, GRAPHIC, "bord des champs et boutons secondaires (border-line)"],
    ["--color-border-focus", bg, GRAPHIC, "anneau de focus"],
    ["--color-status-error", bg, TEXT, "erreurs en ligne (text-error)"],
    ["--color-status-success", bg, TEXT, "confirmations (text-success)"],
    ["--color-status-warning", bg, TEXT, "avertissements (text-warning)"],
  ]),
  ["--color-text-primary", "--color-bg-selected", TEXT, "ligne ou option choisie (bg-selected)"],
  ["--color-text-secondary", "--color-bg-selected", TEXT, "ligne choisie, texte secondaire"],
  ["--color-border-focus", "--color-bg-selected", GRAPHIC, "anneau de focus sur une ligne choisie"],
  ["--color-accent-secondary", "--color-bg-primary", GRAPHIC, "losange de l'onglet actif (bg-ornament)"],
  ["--color-accent-secondary", "--color-bg-secondary", GRAPHIC, "losange sur la barre d'onglets (bg-card)"],
  ["--color-accent-primary", "--color-bg-primary", GRAPHIC, "bouton primaire sur la page"],
  ["--color-on-accent", "--color-accent-primary", TEXT, "bouton primaire (text-accent-ink)"],
  ["--color-on-accent", "--color-accent-primary-hover", TEXT, "bouton primaire survolé"],
  ["--color-on-accent", "--color-accent-primary-active", TEXT, "bouton primaire enfoncé"],
  ["--color-text-inverse", "--color-bg-inverse", TEXT, "toast, option choisie (bg-inverse)"],
  ["--color-bg-primary", "--color-status-error", TEXT, "bouton de suppression (bg-error text-page)"],
  ["--color-status-success", "--color-status-success-bg", TEXT, "pastille Acceptée"],
  ["--color-status-warning", "--color-status-warning-bg", TEXT, "pastille En attente"],
  ["--color-status-error", "--color-status-error-bg", TEXT, "pastille Refusée, résumé d'erreurs"],
  ["--color-status-info", "--color-status-info-bg", TEXT, "pastille automatique"],
  // DiffView (modération) : lignes ajoutées et retirées, posées dans une carte (bg-card), signées « + » ou « − » et nommées par un libellé (pas seulement la couleur).
  ["--color-text-primary", "--color-status-success-bg", TEXT, "ligne ajoutée du diff (bg-success-soft text-ink)"],
  ["--color-text-primary", "--color-status-error-bg", TEXT, "ligne retirée du diff (bg-error-soft text-ink)"],
  ["--color-text-secondary", "--color-status-success-bg", TEXT, "« ligne vide » ajoutée (text-ink-2)"],
  ["--color-text-secondary", "--color-status-error-bg", TEXT, "« ligne vide » retirée (text-ink-2)"],
];

const READER_PAIRS: Pair[] = [
  ["--reader-text", "--reader-bg", LYRICS, "paroles"],
  ["--reader-translit", "--reader-bg", LYRICS, "ligne latine des paroles"],
  ["--reader-text-secondary", "--reader-bg", TEXT, "sous-titre, explications"],
  ["--reader-accent-text", "--reader-bg", TEXT, "position « 3 / 12 »"],
  ["--reader-accent", "--reader-bg", GRAPHIC, "losange et éléments graphiques"],
  ["--reader-control-text", "--reader-control-bg", TEXT, "boutons du lecteur, note, pastilles"],
  ["--reader-control-text", "--reader-control-bg-pressed", TEXT, "bouton enfoncé ou ouvert"],
  ["--reader-bg", "--reader-control-text", TEXT, "bouton plein, mode d'affichage choisi"],
  ["--reader-on-accent", "--reader-accent", TEXT, "bouton « suivant » plein (bg-reader-accent)"],
  ["--reader-focus", "--reader-bg", GRAPHIC, "anneau de focus"],
  ["--reader-focus", "--reader-control-bg", GRAPHIC, "anneau de focus autour d'un bouton"],
];

describe("contrastes des tokens : app en clair", () => checkPairs(scopes.light, APP_PAIRS));
describe("contrastes des tokens : app en sombre", () => checkPairs(scopes.dark, APP_PAIRS));
describe("contrastes des tokens : lecteur sombre (défaut)", () => checkPairs(scopes.reader, READER_PAIRS));
describe("contrastes des tokens : lecteur clair", () => checkPairs(scopes.readerLight, READER_PAIRS));
describe("contrastes des tokens : Sidi Bou Saïd en clair", () => checkPairs(scopes.sbsLight, APP_PAIRS));
describe("contrastes des tokens : Sidi Bou Saïd en sombre", () => checkPairs(scopes.sbsDark, APP_PAIRS));
describe("contrastes des tokens : lecteur Sidi Bou Saïd", () => checkPairs(scopes.sbsReader, READER_PAIRS));
describe("contrastes des tokens : lecteur Sidi Bou Saïd clair", () => checkPairs(scopes.sbsReaderLight, READER_PAIRS));

describe("contrastes des tokens : paroles de la fiche chanson ([data-lyrics=page])", () => {
  // Les paroles prennent la couleur du texte de la page ; la ligne latine prend --color-text-secondary.
  for (const [name, scope] of [["clair", scopes.light], ["sombre", scopes.dark]] as const) {
    it(`paroles et ligne latine ≥ 7:1 sur la page, en ${name}`, () => {
      expect(contrastRatio(scope["--color-text-primary"], scope["--color-bg-primary"])).toBeGreaterThanOrEqual(LYRICS);
      expect(contrastRatio(scope["--color-text-secondary"], scope["--color-bg-primary"])).toBeGreaterThanOrEqual(LYRICS);
    });
  }
});

describe("cohérence des tokens", () => {
  it("le sombre demandé par le système redit exactement [data-theme=dark]", () => {
    expect(scopes.systemDark).toEqual(scopes.darkOverrides);
  });

  it("dans le lecteur, l'anneau de focus par défaut prend la couleur de focus du lecteur", () => {
    // Un élément du lecteur sans classe focus-visible:outline-reader-focus (zone des paroles, qui défile)
    // garde l'anneau global : il doit prendre la couleur de focus du lecteur, sombre comme clair, dans chaque ambiance.
    expect(scopes.reader["--color-border-focus"]).toBe(scopes.reader["--reader-focus"]);
    expect(scopes.readerLight["--color-border-focus"]).toBe(scopes.readerLight["--reader-focus"]);
  });
});

describe("contrastes des tokens : texte blanc sur l'extrémité sombre des dégradés", () => {
  // La carte de séance et les en-têtes en pochette posent leur texte blanc dans le coin bas, côté sombre.
  it.each([
    ["#8A2BE2", "violet, B1"],
    ["#2A1B4D", "nuit, B1"],
    ["#1F5FBF", "cobalt, B2"],
    ["#0B1E4D", "nuit, B2"],
  ])("blanc sur %s (%s) ≥ 4,5:1", (bg) => {
    expect(contrastRatio("#FFFFFF", bg)).toBeGreaterThanOrEqual(TEXT);
  });
});

describe("contrastes des tokens : texte blanc sur les pochettes, sous le voile", () => {
  // Chaque couleur de chaque dégradé (la plus claire est le pire cas), assombrie par le voile à l'endroit du titre (opacité pleine).
  const alpha = (scope: TokenScope) => parseColor(scope["--cover-scrim"].match(/rgba\([^)]*\)/)![0]).a;
  describe.each([
    ["Coucher de soleil", "light"],
    ["Sidi Bou Saïd", "sbsLight"],
  ] as const)("%s", (_name, key) => {
    it.each([1, 2, 3, 4, 5])("blanc sur le dégradé %i assombri par le voile ≥ 4,5:1", (n) => {
      const scope = scopes[key];
      const a = alpha(scope);
      for (const [hex] of scope[`--cover-${n}`].matchAll(/#[0-9a-f]{6}/gi)) {
        const { r, g, b } = parseColor(hex);
        const ratio = contrastRatio("#FFFFFF", { r: r * (1 - a), g: g * (1 - a), b: b * (1 - a), a: 1 });
        expect(ratio, `${hex} : ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXT);
      }
    });
  });
});

describe("contrastes des tokens : texte blanc sur --gradient-hero, sous --hero-scrim", () => {
  it.each([
    ["Coucher de soleil", "light"],
    ["Sidi Bou Saïd", "sbsLight"],
  ] as const)("%s : chaque couleur du dégradé, assombrie par le voile uniforme, ≥ 4,5:1", (_name, key) => {
    const scope = scopes[key];
    const a = parseColor(scopes.light["--hero-scrim"].match(/rgba\([^)]*\)/)![0]).a;
    const colors = [...scope["--gradient-hero"].matchAll(/#[0-9a-f]{6}/gi)];
    expect(colors).toHaveLength(4);
    for (const [hex] of colors) {
      const { r, g, b } = parseColor(hex);
      const ratio = contrastRatio("#FFFFFF", { r: r * (1 - a), g: g * (1 - a), b: b * (1 - a), a: 1 });
      expect(ratio, `${hex} : ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXT);
    }
  });
});

describe("contrastes : icône blanche du bouton ⋯ de la chanson (SongMenu) sur les pochettes", () => {
  // Le bouton est en haut de l'en-tête, là où le dégradé est le plus clair. Pire cas : la couleur la plus claire de
  // chaque pochette, assombrie par le seul fond du bouton (bg-black/NN), sans compter --hero-scrim posé en dessous.
  // C'est une icône sans texte : le seuil est celui des éléments graphiques.
  const source = readFileSync(path.resolve(__dirname, "../../../src/components/song/SongMenu.tsx"), "utf8");
  const match = source.match(/bg-black\/(\d+) text-white/);
  it("SongMenu pose bien une icône blanche sur un fond noir translucide", () => {
    expect(match).not.toBeNull();
  });
  const a = Number(match?.[1] ?? 0) / 100;
  describe.each([
    ["Coucher de soleil", "light"],
    ["Sidi Bou Saïd", "sbsLight"],
  ] as const)("%s", (_name, key) => {
    it.each([1, 2, 3, 4, 5])("blanc sur le dégradé %i sous le fond du bouton ≥ 3:1", (n) => {
      for (const [hex] of scopes[key][`--cover-${n}`].matchAll(/#[0-9a-f]{6}/gi)) {
        const { r, g, b } = parseColor(hex);
        const ratio = contrastRatio("#FFFFFF", { r: r * (1 - a), g: g * (1 - a), b: b * (1 - a), a: 1 });
        expect(ratio, `${hex} : ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(GRAPHIC);
      }
    });
  });
});

describe("cohérence des tokens Sidi Bou Saïd", () => {
  it("le sombre demandé par le système redit exactement le sombre explicite", () => {
    expect(scopes.sbsSystemDark).toEqual(scopes.sbsDarkOverrides);
  });

  it("le sombre redéfinit chaque couleur du sombre B1 (sinon le clair B2, plus bas dans le fichier, le masquerait)", () => {
    const names = Object.keys(scopes.darkOverrides).filter((name) => name.startsWith("--color-"));
    expect(names.filter((name) => scopes.sbsDarkOverrides[name] === undefined)).toEqual([]);
  });
});
