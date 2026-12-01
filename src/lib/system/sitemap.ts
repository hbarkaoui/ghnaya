// Plan 5 : /sitemap.xml, les pages publiques et les chansons publiées (celles que robots.ts laisse aux moteurs).
import type { MetadataRoute } from "next";

/** Pages publiques fixes. Les espaces privés de robots.ts n'y figurent pas. */
export const PUBLIC_PATHS = ["/", "/recherche", "/a-propos/conditions", "/a-propos/confidentialite", "/a-propos/droits"];

/** Limite du protocole sitemaps.org pour un fichier. shortcut: au-delà, passer à generateSitemaps. */
export const MAX_URLS = 50_000;

export function sitemapEntries(baseUrl: string, songs: readonly { id: string; updatedAt: Date }[]): MetadataRoute.Sitemap {
  const base = baseUrl.replace(/\/+$/, "");
  return [
    ...PUBLIC_PATHS.map((path) => ({ url: `${base}${path === "/" ? "" : path}` })),
    ...songs.slice(0, MAX_URLS - PUBLIC_PATHS.length).map((s) => ({ url: `${base}/chanson/${s.id}`, lastModified: s.updatedAt })),
  ];
}
