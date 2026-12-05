// Plan 1, tâche 6 : écriture des artistes, fusionnés sur leur clé d'identité.
import { eq, sql } from "drizzle-orm";
import type { Executor } from "@/lib/db/client";
import { artistRedirects, artists } from "@/lib/db/schema";
import { normalizeLatin } from "@/lib/text/normalizeLatin";
import { lockArtistKeys } from "./artistRedirects";
import { artistSearchColumns, type ArtistNames } from "./searchColumns";

export interface ArtistInput {
  nameAr?: string;
  nameLatin?: string;
  aliases?: string[];
}

export interface UpsertedArtist {
  id: string;
  identityKey: string;
  names: ArtistNames;
}

export function artistIdentityKey(a: { nameAr?: string | null; nameLatin?: string | null }): string {
  const name = a.nameLatin ?? a.nameAr;
  if (!name) throw new Error("Un artiste doit avoir un nom arabe ou latin.");
  return normalizeLatin(name);
}

/** L'artiste vers lequel la clé est redirigée, tant qu'aucun artiste ne la porte. */
async function redirectedArtist(db: Executor, identityKey: string): Promise<UpsertedArtist | null> {
  const [row] = await db
    .select({
      id: artists.id,
      identityKey: artists.identityKey,
      nameAr: artists.nameAr,
      nameLatin: artists.nameLatin,
      aliases: artists.aliases,
    })
    .from(artistRedirects)
    .innerJoin(artists, eq(artists.id, artistRedirects.artistId))
    .where(
      sql`${artistRedirects.identityKey} = ${identityKey}
        AND NOT EXISTS (SELECT 1 FROM artists own WHERE own.identity_key = ${identityKey})`,
    );
  if (!row) return null;
  const { id, identityKey: targetKey, ...names } = row;
  return { id, identityKey: targetKey, names };
}

/**
 * Crée l'artiste ou complète celui qui porte sa clé d'identité. Une clé redirigée (renommage, alias, fusion)
 * renvoie l'artiste visé sans toucher à ses noms.
 */
export function upsertArtist(db: Executor, input: ArtistInput): Promise<UpsertedArtist> {
  const identityKey = artistIdentityKey(input);
  return db.transaction(async (tx) => {
    await lockArtistKeys(tx, "shared");
    const target = await redirectedArtist(tx, identityKey);
    if (target) return target;
    const [row] = await tx
      .insert(artists)
      .values({
        nameAr: input.nameAr ?? null,
        nameLatin: input.nameLatin ?? null,
        aliases: input.aliases ?? [],
        identityKey,
      })
      .onConflictDoUpdate({
        target: artists.identityKey,
        set: {
          nameAr: sql`COALESCE(${artists.nameAr}, excluded.name_ar)`,
          nameLatin: sql`COALESCE(${artists.nameLatin}, excluded.name_latin)`,
          aliases: sql`ARRAY(SELECT DISTINCT unnest(${artists.aliases} || excluded.aliases))`,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    const names: ArtistNames = { nameAr: row.nameAr, nameLatin: row.nameLatin, aliases: row.aliases };
    await tx.update(artists).set(artistSearchColumns(names)).where(eq(artists.id, row.id));
    return { id: row.id, identityKey, names };
  });
}
