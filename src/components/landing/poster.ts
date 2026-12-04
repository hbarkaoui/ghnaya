import type { CSSProperties } from "react";

/**
 * Couleurs de l'affiche de concert (spec § 10), seule source : la page de présentation, l'en-tête et le pied de page
 * de l'accueil, la barre d'état (theme-color) et l'image de partage. Elles ne suivent ni le mode ni l'ambiance.
 */
export const POSTER = {
  paper: "#FAF1DE",
  ink: "#17151C",
  inkSoft: "#48444F",
  red: "#B8371C",
  sun: "#F2B33D",
  white: "#FFFFFF",
  /** Survols : rouge et papier un cran plus sombres, soleil un cran plus clair. */
  redDark: "#9A2D16",
  paperDark: "#F0E2C4",
  sunLight: "#F6C66A",
  /** Confirmation de suppression du compte : valeurs du mode clair, l'affiche étant toujours claire. */
  success: "#1A5E40",
  successBg: "#DDF1E6",
} as const;

/** Variables posées sur l'élément `[data-poster]` ; globals.css en tire les tokens du thème pour tout ce qu'il contient. */
export const POSTER_VARS = {
  "--poster-paper": POSTER.paper,
  "--poster-ink": POSTER.ink,
  "--poster-ink-soft": POSTER.inkSoft,
  "--poster-red": POSTER.red,
  "--poster-sun": POSTER.sun,
  "--poster-white": POSTER.white,
  "--poster-red-dark": POSTER.redDark,
  "--poster-paper-dark": POSTER.paperDark,
  "--poster-sun-light": POSTER.sunLight,
  "--poster-success": POSTER.success,
  "--poster-success-bg": POSTER.successBg,
} as CSSProperties;
