import {
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  Noto_Naskh_Arabic,
  Readex_Pro,
  Reem_Kufi,
} from "next/font/google";

// Police graphique : grandes lettres des pochettes, filigranes, titres décoratifs (spec § 3.1).
// Les noms de variables correspondent à ceux attendus par design-tokens.css.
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

// IBM Plex Sans (latin seul) : réservé à la ligne de translittération du lecteur.
const plexSans = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500"],
  variable: "--font-plex-sans",
  display: "swap",
  preload: false,
});

const notoNaskh = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500"],
  variable: "--font-noto-naskh",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-plex-mono",
  display: "swap",
  preload: false,
});

export const fontVariables = [reemKufi, readexPro, plexSans, notoNaskh, plexMono]
  .map((font) => font.variable)
  .join(" ");
