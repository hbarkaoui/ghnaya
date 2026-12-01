import { describe, expect, it } from "vitest";
import { MAX_URLS, PUBLIC_PATHS, sitemapEntries } from "@/lib/system/sitemap";

describe("sitemapEntries", () => {
  const at = new Date("2026-12-01T00:00:00Z");

  it("liste les pages publiques puis les chansons, sans double barre", () => {
    const urls = sitemapEntries("https://ghnaya.com/", [{ id: "abc", updatedAt: at }]);
    expect(urls.map((u) => u.url)).toEqual([
      "https://ghnaya.com",
      "https://ghnaya.com/recherche",
      "https://ghnaya.com/a-propos/conditions",
      "https://ghnaya.com/a-propos/confidentialite",
      "https://ghnaya.com/a-propos/droits",
      "https://ghnaya.com/chanson/abc",
    ]);
    expect(urls.at(-1)?.lastModified).toBe(at);
  });

  it("ne dépasse pas la limite du protocole", () => {
    const songs = Array.from({ length: MAX_URLS }, (_, i) => ({ id: String(i), updatedAt: at }));
    expect(sitemapEntries("https://ghnaya.com", songs)).toHaveLength(MAX_URLS);
    expect(PUBLIC_PATHS.every((p) => !p.startsWith("/moi"))).toBe(true);
  });
});
