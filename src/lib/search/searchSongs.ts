import { sql, type SQL } from "drizzle-orm";
import { titleOrder } from "@/lib/catalog/titleOrder";
import { db } from "@/lib/db/client";
import type { Dialect } from "@/lib/db/schema";
import {
  findSnippet,
  LYRICS_KEY_MIN_LENGTH,
  LYRICS_KEY_SCORE_MIN_LENGTH,
  lyricsWords,
  MIN_SIGNIFICANT,
  prepareQuery,
  SCORE,
  TITLE_KEY_MIN_LENGTH,
  WHOLE_KEY_MIN_LENGTH,
  WORD_SIMILARITY_THRESHOLD,
  type PreparedQuery,
} from "./query";
import { PAGE_SIZE, type ArtistHit, type ArtistRef, type SearchField, type SearchOptions, type SearchResult } from "./types";

const COL = {
  searchAr: sql.raw("s.search_ar"),
  searchLatin: sql.raw("s.search_latin"),
  searchKey: sql.raw("s.search_key"),
  lyricsSearchAr: sql.raw("s.lyrics_search_ar"),
  lyricsSearchKey: sql.raw("s.lyrics_search_key"),
};
const TITLE_COL = {
  searchAr: sql.raw("s.title_search_ar"),
  searchLatin: sql.raw("s.title_search_latin"),
  searchKey: sql.raw("s.title_search_key"),
};
const ARTIST_COL = {
  searchAr: sql.raw("a.search_ar"),
  searchLatin: sql.raw("a.search_latin"),
  searchKey: sql.raw("a.search_key"),
};

// Les chaînes normalisées ne contiennent que des lettres, des chiffres et des espaces :
// aucun caractère spécial de LIKE (% ou _) ne peut s'y trouver.
const contains = (column: SQL, value: string): SQL => sql`${column} LIKE ${`%${value}%`}`;
const wordStart = (column: SQL, value: string): SQL => sql`(' ' || ${column}) LIKE ${`% ${value}%`}`;
// Expression régulière plutôt que `' ' || colonne LIKE` : pg_trgm la sert par l'index GIN de la colonne.
// Une clé ne contient que des lettres minuscules : aucun caractère spécial ne peut s'y glisser.
const wholeWord = (column: SQL, value: string): SQL => sql`${column} ~ ${`(^| )${value}( |$)`}`;
const or = (parts: SQL[]): SQL => (parts.length > 0 ? sql`(${sql.join(parts, sql` OR `)})` : sql`false`);

interface NameColumns {
  searchAr: SQL;
  searchLatin: SQL;
  searchKey: SQL;
}

/** Correspondances sur des titres et des noms (chanson entière, titres seuls ou artiste : mêmes règles). */
function nameClauses(q: PreparedQuery, columns: NameColumns) {
  const textPrefix: SQL[] = [];
  const keyPrefix: SQL[] = [];
  const similarity: SQL[] = [];
  const match: SQL[] = [];
  const texts: Array<[string, SQL]> = [
    [q.ar, columns.searchAr],
    [q.lat, columns.searchLatin],
  ];
  for (const [value, column] of texts) {
    if (!value) continue;
    textPrefix.push(wordStart(column, value));
    similarity.push(sql`word_similarity(${value}, ${column})`);
    match.push(sql`${value} <% ${column}`, contains(column, value));
  }
  if (q.key.length >= TITLE_KEY_MIN_LENGTH) {
    keyPrefix.push(wordStart(columns.searchKey, q.key));
    similarity.push(sql`${SCORE.keySimilarityFactor} * word_similarity(${q.key}, ${columns.searchKey})`);
    match.push(sql`${q.key} <% ${columns.searchKey}`, contains(columns.searchKey, q.key));
  } else if (q.key.length >= WHOLE_KEY_MIN_LENGTH) {
    const whole = wholeWord(columns.searchKey, q.key);
    keyPrefix.push(whole);
    match.push(whole);
  }
  return { textPrefix, keyPrefix, similarity, match };
}

/**
 * Barème de la spec §6.2 (valeurs dans `SCORE`) : titre ou artiste qui commence par la requête, en texte
 * exact (10 points) ou seulement par sa clé (5 points) ; meilleure word_similarity des colonnes, jusqu'à
 * 6 points ; passage trouvé dans les paroles, 3 points. Des paroles qui n'ont que tous les mots de la requête arabe
 * (`lyricsWords`) sont trouvées, sans points. `field` restreint la recherche au titre ou aux paroles ; avec « artiste », les clauses portent sur `artists a`.
 */
export function searchClauses(
  q: PreparedQuery,
  inLyrics: boolean,
  field?: SearchField,
): { score: SQL; lyricsMatch: SQL; where: SQL } {
  const { textPrefix, keyPrefix, similarity, match } =
    field === "paroles"
      ? { textPrefix: [], keyPrefix: [], similarity: [], match: [] }
      : nameClauses(q, field === "titre" ? TITLE_COL : field === "artiste" ? ARTIST_COL : COL);
  const searchLyrics = inLyrics && (field === undefined || field === "paroles");

  const lyrics: SQL[] = [];
  const scoredLyrics: SQL[] = [];
  if (searchLyrics && q.ar) {
    const found = contains(COL.lyricsSearchAr, q.ar);
    lyrics.push(found);
    scoredLyrics.push(found);
    const words = lyricsWords(q);
    if (words.length > 0) {
      // Chaque mot passe par l'index GIN de la colonne, et PostgreSQL croise les résultats.
      const each = words.map((w) => contains(COL.lyricsSearchAr, w));
      lyrics.push(sql`(${sql.join(each, sql` AND `)})`);
    }
  }
  // Spec §6.2 : la clé ne cherche dans les paroles que pour une requête en latin ; en arabe, le texte
  // normalisé suffit, et une clé de 4 consonnes se retrouve dans les paroles d'une chanson sur dix.
  if (searchLyrics && q.lat && q.key.length >= LYRICS_KEY_MIN_LENGTH) {
    const found = contains(COL.lyricsSearchKey, q.key);
    lyrics.push(found);
    if (q.key.length >= LYRICS_KEY_SCORE_MIN_LENGTH) scoredLyrics.push(found);
  }
  match.push(...lyrics);

  const best = similarity.length > 0 ? sql.join(similarity, sql`, `) : sql`0`;
  const score = sql`((CASE WHEN ${or(textPrefix)} THEN ${SCORE.textPrefix}
      WHEN ${or(keyPrefix)} THEN ${SCORE.keyPrefix} ELSE 0 END)
    + ${SCORE.similarity} * GREATEST(${best})
    + (CASE WHEN ${or(scoredLyrics)} THEN ${SCORE.lyrics} ELSE 0 END))`;
  return { score, lyricsMatch: or(lyrics), where: or(match) };
}

interface RawRow extends Record<string, unknown> {
  id: string;
  title_ar: string | null;
  title_latin: string | null;
  dialect: Dialect;
  total: string;
  lyrics: string | null;
  artists: ArtistRef[];
}

function pageNumber(requested = 1): number {
  const page = Math.floor(requested);
  return Number.isFinite(page) ? Math.max(1, page) : 1;
}

/**
 * Interface unique de recherche (plan 1, tâche 7) : titre, artistes et paroles, en arabe comme en
 * arabizi, dans les chansons publiées, 20 résultats par page. Au-delà de la dernière page, la liste est
 * vide et le total vaut 0.
 */
export async function searchSongs(raw: string, opts: SearchOptions = {}): Promise<SearchResult> {
  const page = pageNumber(opts.page);
  const q = prepareQuery(raw);
  if (q.significant < MIN_SIGNIFICANT) return { items: [], total: 0, page, tooShort: true };

  const { score, lyricsMatch, where } = searchClauses(q, opts.inLyrics ?? true, opts.field);
  const filters: SQL[] = [sql`s.status = 'published'`, where];
  if (opts.dialect) filters.push(sql`s.dialect = ${opts.dialect}`);
  if (opts.artistId) {
    filters.push(
      sql`EXISTS (SELECT 1 FROM song_artists f WHERE f.song_id = s.id AND f.artist_id::text = ${opts.artistId})`,
    );
  }
  const offset = (page - 1) * PAGE_SIZE;
  const order = opts.sortLocale ? sql`(rank = 1) DESC, sort_title, id` : sql`rank`;

  const rows = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(WORD_SIMILARITY_THRESHOLD)}, true)`,
    );
    const res = await tx.execute<RawRow>(sql`
      WITH hits AS (
        SELECT s.id, s.title_ar, s.title_latin, s.dialect,
          ${lyricsMatch} AS lyrics_match,
          ${score} AS score,
          ${titleOrder(opts.sortLocale ?? "fr")} AS sort_title
        FROM songs s
        WHERE ${sql.join(filters, sql` AND `)}
      ), ranked AS (
        SELECT *, count(*) OVER () AS total,
          row_number() OVER (ORDER BY score DESC, COALESCE(title_latin, title_ar), id) AS rank
        FROM hits
      ), page AS (
        SELECT *, row_number() OVER (ORDER BY ${order}) AS n
        FROM ranked
        ORDER BY n
        LIMIT ${PAGE_SIZE} OFFSET ${offset}
      )
      SELECT p.id, p.title_ar, p.title_latin, p.dialect, p.total,
        CASE WHEN p.lyrics_match THEN (SELECT l.lyrics FROM songs l WHERE l.id = p.id) END AS lyrics,
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', a.id, 'nameAr', a.name_ar, 'nameLatin', a.name_latin, 'role', sa.role
          ) ORDER BY sa.position)
          FROM song_artists sa JOIN artists a ON a.id = sa.artist_id
          WHERE sa.song_id = p.id
        ), '[]'::json) AS artists
      FROM page p
      ORDER BY p.n`);
    return res.rows;
  });

  return {
    items: rows.map((r) => ({
      id: r.id,
      titleAr: r.title_ar,
      titleLatin: r.title_latin,
      dialect: r.dialect,
      artists: r.artists,
      snippet: r.lyrics ? findSnippet(r.lyrics, q) : null,
    })),
    total: rows.length > 0 ? Number(rows[0].total) : 0,
    page,
    tooShort: false,
  };
}

/**
 * Artistes dont un nom ou un alias correspond, avec au moins une chanson publiée. Comme les chansons : avec
 * `sortLocale`, le plus pertinent d'abord, puis les autres par ordre alphabétique.
 */
export async function searchArtists(
  raw: string,
  opts: Pick<SearchOptions, "page" | "sortLocale"> = {},
): Promise<{ items: ArtistHit[]; total: number; tooShort: boolean }> {
  const q = prepareQuery(raw);
  if (q.significant < MIN_SIGNIFICANT) return { items: [], total: 0, tooShort: true };

  const { score, where } = searchClauses(q, false, "artiste");
  const order = opts.sortLocale ? sql`(rank = 1) DESC, sort_name, id` : sql`rank`;
  const offset = (pageNumber(opts.page) - 1) * PAGE_SIZE;

  const rows = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(WORD_SIMILARITY_THRESHOLD)}, true)`,
    );
    const res = await tx.execute<{ id: string; name_ar: string | null; name_latin: string | null; songs: string; total: string }>(sql`
      WITH hits AS (
        SELECT a.id, a.name_ar, a.name_latin, ${score} AS score,
          ${titleOrder(opts.sortLocale ?? "fr", "a.name_ar", "a.name_latin")} AS sort_name,
          (SELECT count(*) FROM song_artists sa JOIN songs s ON s.id = sa.song_id
            WHERE sa.artist_id = a.id AND s.status = 'published') AS songs
        FROM artists a
        WHERE ${where}
      ), ranked AS (
        SELECT *, count(*) OVER () AS total,
          row_number() OVER (ORDER BY score DESC, COALESCE(name_latin, name_ar), id) AS rank
        FROM hits
        WHERE songs > 0
      )
      SELECT * FROM ranked ORDER BY ${order} LIMIT ${PAGE_SIZE} OFFSET ${offset}`);
    return res.rows;
  });

  return {
    items: rows.map((r) => ({ id: r.id, nameAr: r.name_ar, nameLatin: r.name_latin, songCount: Number(r.songs) })),
    total: rows.length > 0 ? Number(rows[0].total) : 0,
    tooShort: false,
  };
}
