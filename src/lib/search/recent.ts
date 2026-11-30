/** Recherches récentes (spec § 6.1), gardées dans le navigateur. */
export const RECENT_MAX = 5;
export const RECENT_KEY = "ghnaya.search.recent";

const key = (q: string) => q.trim().replace(/\s+/g, " ").toLocaleLowerCase();

/** Une recherche se lance à partir de 2 lettres ou chiffres (« Tapez au moins 2 lettres ») : en deçà, rien à retenir. */
const MIN_LETTERS = 2;
const letters = (q: string) => q.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

export function pushRecent(list: string[], query: string): string[] {
  const q = query.trim().replace(/\s+/g, " ");
  if (letters(q) < MIN_LETTERS) return list;
  return [q, ...list.filter((item) => key(item) !== key(q))].slice(0, RECENT_MAX);
}

/** Liste lue dans le stockage du navigateur ; vide si le stockage est absent ou illisible. */
export function readRecent(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function writeRecent(list: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // Stockage indisponible (navigation privée) : pas de récentes, la recherche marche quand même.
  }
}
