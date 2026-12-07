/**
 * Classes partagées des boutons et des champs (tokens uniquement), pour les formulaires des clubs.
 * La tâche 13 (TextField, FormError…) pourra les reprendre dans de vrais composants.
 */
const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-semibold transition-colors duration-(--duration-fast) disabled:cursor-not-allowed disabled:opacity-60";

export const BUTTON_PRIMARY = `${BUTTON} bg-accent text-accent-ink hover:bg-accent-hover`;
export const BUTTON_SECONDARY = `${BUTTON} border border-line text-ink hover:bg-well`;
export const BUTTON_DANGER = `${BUTTON} bg-error text-page hover:opacity-90`;
export const BUTTON_DANGER_OUTLINE = `${BUTTON} border border-error text-error hover:bg-error-soft`;

/** Case de la rangée d'actions de la fiche chanson : icône au-dessus d'un libellé court. */
export const TILE =
  "flex min-h-15 min-w-0 flex-col items-center justify-center gap-1 rounded-lg bg-card px-1 py-1.5 text-center text-xs break-words text-ink transition-colors duration-(--duration-fast) hover:bg-well";

/** Colonne d'une page en grilles : celle de 640 px en mobile, tout l'écran (--max-width-page) à partir de 768 px. */
export const WIDE_COLUMN = "max-w-content md:max-w-page";

/** Page en deux colonnes : celle de 640 px jusqu'à 1023 px, tout l'écran à partir de 1024 px (avec `SPLIT`). */
export const SPLIT_COLUMN = "max-w-content lg:max-w-page";

/** Deux colonnes à partir de 1024 px, empilées en dessous. L'espacement en colonne unique reste à la page. */
export const SPLIT = "lg:grid lg:grid-cols-2 lg:items-start lg:gap-8";

/** Listes de cartes : une colonne en mobile, 2 à partir de 768 px, 3 à partir de 1024 px pour `CARD_GRID`. */
export const CARD_GRID_2 = "grid grid-cols-1 gap-3 md:grid-cols-2";
export const CARD_GRID = `${CARD_GRID_2} lg:grid-cols-3`;

export const FIELD =
  "min-h-11 w-full rounded-md border border-line bg-card px-4 text-base text-ink placeholder:text-ink-3 aria-invalid:border-error";
export const LABEL = "block font-medium";
export const FIELD_ERROR = "mt-1.5 text-sm text-error";
export const FIELD_HINT = "mt-1.5 text-sm text-ink-2";
