// Dashboard d'admin, lot 3 : noms d'artiste saisis dans `/admin/artistes` (spec 2026-12-04 § 6.2), en fonctions pures.
import { ARTIST_NAME_MAX_LENGTH } from "@/lib/contribution/validate";
import { detectScript } from "@/lib/text/detectScript";
import { normalizeLatin } from "@/lib/text/normalizeLatin";

export interface ArtistNameInput {
  nameAr: string | null;
  nameLatin: string | null;
}

/** Espaces réduits, octet nul retiré ; une chaîne vide ou absente donne "". */
export function cleanArtistName(raw: unknown): string {
  return typeof raw === "string" ? raw.replaceAll("\u0000", "").replace(/\s+/g, " ").trim() : "";
}

/**
 * La clé que le retrait de l'alias libère, et dont la redirection part avec lui ; nulle si un nom ou un autre alias
 * de l'artiste la donne aussi. La clé de l'artiste vient de ses noms : elle n'est jamais libérée.
 */
export function freedKey(artist: ArtistNameInput & { aliases: string[] }, alias: string): string | null {
  const key = normalizeLatin(alias);
  const others = [artist.nameAr, artist.nameLatin, ...artist.aliases.filter((other) => other !== alias)];
  return others.some((name) => !!name && normalizeLatin(name) === key) ? null : key;
}

export type NamesError = "missing" | "tooLong" | "arNotArabic" | "latinHasArabic" | "unusable";

export function parseArtistNames(
  rawAr: unknown,
  rawLatin: unknown,
): { ok: true; names: ArtistNameInput } | { ok: false; error: NamesError } {
  const nameAr = cleanArtistName(rawAr) || null;
  const nameLatin = cleanArtistName(rawLatin) || null;
  const identity = nameLatin ?? nameAr;
  if (identity === null) return { ok: false, error: "missing" };
  if ([nameAr, nameLatin].some((name) => name !== null && name.length > ARTIST_NAME_MAX_LENGTH)) {
    return { ok: false, error: "tooLong" };
  }
  if (nameAr !== null && detectScript(nameAr) === "latin") return { ok: false, error: "arNotArabic" };
  if (nameLatin !== null && detectScript(nameLatin) !== "latin") return { ok: false, error: "latinHasArabic" };
  // Le nom d'identité doit donner une clé : sans elle, aucun import ni redirection ne retrouverait l'artiste.
  if (normalizeLatin(identity) === "") return { ok: false, error: "unusable" };
  return { ok: true, names: { nameAr, nameLatin } };
}
