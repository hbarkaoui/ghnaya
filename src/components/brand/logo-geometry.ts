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
