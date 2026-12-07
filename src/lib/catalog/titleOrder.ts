import { sql, type SQL } from "drizzle-orm";

/**
 * Clé de tri alphabétique de `songs s` (ou des noms d'`artists a`), dans le titre de la langue d'interface (voir `sections.ts`) : sans la
 * ponctuation de tête, et les alifs à hamza rangés avec l'alif (ICU les classerait à part).
 */
export function titleOrder(locale: string, ar = "s.title_ar", latin = "s.title_latin"): SQL {
  const arabic = locale === "ar";
  const title = arabic ? `COALESCE(${ar}, ${latin})` : `COALESCE(${latin}, ${ar})`;
  return sql.raw(
    `translate(regexp_replace(${title}, '^[^[:alnum:]]+', ''), 'أإآٱ', 'اااا') COLLATE "${arabic ? "ar-x-icu" : "und-x-icu"}"`,
  );
}
