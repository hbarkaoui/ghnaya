import type { MetadataRoute } from "next";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { MAX_URLS, sitemapEntries } from "@/lib/system/sitemap";

// Lit la base : jamais calculé au build.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const res = await db.execute<{ id: string; updated_at: Date }>(
    sql`SELECT id, updated_at FROM songs WHERE status = 'published' ORDER BY updated_at DESC LIMIT ${MAX_URLS}`,
  );
  return sitemapEntries(
    process.env.BETTER_AUTH_URL ?? "",
    res.rows.map((r) => ({ id: r.id, updatedAt: new Date(r.updated_at) })),
  );
}
