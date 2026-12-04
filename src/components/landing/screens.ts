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
