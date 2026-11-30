/**
 * Pochette générée : fonctions pures, sans dépendance au rendu.
 * Le même nom donne toujours la même pochette (hachage déterministe du nom normalisé).
 */

export type CoverGradient = 1 | 2 | 3 | 4 | 5;

export interface CoverStyle {
  /** Dégradé de l'ambiance : token --cover-n. */
  gradient: CoverGradient;
  initial: string;
}

const normalize = (name: string) =>
  name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("fr");

/** FNV-1a 32 bits sur les points de code, suivi du brassage final de MurmurHash3 (meilleure répartition). */
export function hashName(name: string): number {
  let h = 0x811c9dc5;
  for (const char of normalize(name)) {
    h ^= char.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Mots génériques ignorés pour choisir l'initiale (« Club des Voix » → V). */
const GENERIC_WORDS = new Set([
  "club", "chorale", "choeur", "chœur", "les", "le", "la", "l", "des", "du", "de", "d", "et",
  "نادي", "جمعية", "فرقة", "كورال",
]);

const firstGrapheme = (text: string): string => {
  const segment = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)[Symbol.iterator]().next();
  return segment.done ? "" : segment.value.segment;
};

/** Initiale affichée sur la couverture : premier mot significatif, sans l'article arabe « ال ». */
export function clubInitial(name: string): string {
  const words = name.normalize("NFC").trim().split(/[\s'’-]+/).filter(Boolean);
  if (words.length === 0) return "·";
  const word = words.find((w) => !GENERIC_WORDS.has(w.toLocaleLowerCase("fr"))) ?? words[0];
  const stem = word.startsWith("ال") && [...word].length > 3 ? word.slice(2) : word;
  return firstGrapheme(stem).toLocaleUpperCase("fr") || "·";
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
