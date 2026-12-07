import { describe, expect, it, vi } from "vitest";
import { QuotaExceededError, youtubeProvider } from "@/lib/video/youtube";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const found = json.bind(null, { items: [{ id: { videoId: "enfants0000" } }, { id: { videoId: "bonne000000" } }] });
const status = () =>
  json({
    items: [
      // L'API ne garantit pas l'ordre : on garde celui de la recherche.
      { id: "bonne000000", status: { embeddable: true, madeForKids: false } },
      { id: "enfants0000", status: { embeddable: true, madeForKids: true } },
    ],
  });
const signal = AbortSignal.timeout(1000);

describe("youtubeProvider", () => {
  it("écarte les vidéos pour enfants et envoie la clé en en-tête", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(found()).mockResolvedValueOnce(status());
    await expect(youtubeProvider("CLE", fetchFn).search("x", signal)).resolves.toBe("bonne000000");
    for (const [url, init] of fetchFn.mock.calls) {
      expect(String(url)).not.toContain("CLE");
      expect(init?.headers).toEqual({ "X-Goog-Api-Key": "CLE" });
    }
    expect(String(fetchFn.mock.calls[0][0])).toContain("videoEmbeddable=true");
  });

  it("rend null sans résultat, sans second appel", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(json({ items: [] }));
    await expect(youtubeProvider("CLE", fetchFn).search("x", signal)).resolves.toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("distingue le quota dépassé des autres erreurs", async () => {
    const quota = vi.fn<typeof fetch>().mockResolvedValue(json({ error: { errors: [{ reason: "quotaExceeded" }] } }, 403));
    await expect(youtubeProvider("CLE", quota).search("x", signal)).rejects.toBeInstanceOf(QuotaExceededError);
    const denied = vi.fn<typeof fetch>().mockResolvedValue(json({ error: { errors: [{ reason: "forbidden" }] } }, 403));
    await expect(youtubeProvider("CLE", denied).search("x", signal)).rejects.toThrow("YouTube search : 403 forbidden");
  });

  it("usable : vrai pour une vidéo intégrable, faux si introuvable", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(status()).mockResolvedValueOnce(json({ items: [] }));
    const provider = youtubeProvider("CLE", fetchFn);
    await expect(provider.usable("bonne000000", signal)).resolves.toBe(true);
    await expect(provider.usable("absente0000", signal)).resolves.toBe(false);
  });
});
