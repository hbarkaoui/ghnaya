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
