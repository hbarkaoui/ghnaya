import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { hitRateLimit, purgeOldRateLimits } from "@/lib/ratelimit/fixedWindow";
import { allowSearch, SEARCH_RATE_LIMIT } from "@/lib/ratelimit/searchLimit";
import { resetDb } from "./helpers";

describe("hitRateLimit", () => {
  beforeEach(resetDb);

  // Fenêtre d'une heure : évite qu'un test chevauche deux fenêtres.
  it("autorise jusqu'à la limite puis refuse", async () => {
    expect(await hitRateLimit("search:1.2.3.4", 2, 3600)).toEqual({ allowed: true, remaining: 1 });
    expect(await hitRateLimit("search:1.2.3.4", 2, 3600)).toEqual({ allowed: true, remaining: 0 });
    expect(await hitRateLimit("search:1.2.3.4", 2, 3600)).toEqual({ allowed: false, remaining: 0 });
  });

  it("compte chaque clé séparément", async () => {
    await hitRateLimit("search:a", 1, 3600);
    expect((await hitRateLimit("search:b", 1, 3600)).allowed).toBe(true);
  });

  it("purge les fenêtres de plus d'un jour", async () => {
    await db.execute(sql`INSERT INTO rate_limits VALUES ('old', now() - interval '2 days', 5)`);
    await purgeOldRateLimits();
    const r = await db.execute<{ n: string }>(sql`SELECT count(*) AS n FROM rate_limits WHERE key = 'old'`);
    expect(Number(r.rows[0].n)).toBe(0);
  });
});

describe("allowSearch", () => {
  beforeEach(resetDb);

  // Petite limite et fenêtre d'une heure : le test ne dépend ni du budget réel ni d'un changement de fenêtre.
  const small = { limit: 2, windowSeconds: 3600 } as const;

  it("compte une personne connectée par son identifiant, pas par l'adresse IP qu'elle partage", async () => {
    const ip = "10.0.0.1"; // Un club derrière le même Wi-Fi.
    expect(await allowSearch({ userId: "nour", ip }, small)).toBe(true);
    expect(await allowSearch({ userId: "nour", ip }, small)).toBe(true);
    expect(await allowSearch({ userId: "nour", ip }, small)).toBe(false);
    // Les autres membres de la salle et un visiteur sur la même IP gardent tout leur budget.
    expect(await allowSearch({ userId: "sami", ip }, small)).toBe(true);
    expect(await allowSearch({ userId: null, ip }, small)).toBe(true);
    const keys = await db.execute<{ key: string }>(sql`SELECT key FROM rate_limits ORDER BY key`);
    expect(keys.rows.map((r) => r.key)).toEqual(["search:ip:10.0.0.1", "search:user:nour", "search:user:sami"]);
  });

  it("compte un visiteur par son adresse IP", async () => {
    expect(await allowSearch({ userId: null, ip: "1.2.3.4" }, small)).toBe(true);
    expect(await allowSearch({ userId: null, ip: "1.2.3.4" }, small)).toBe(true);
    expect(await allowSearch({ userId: null, ip: "1.2.3.4" }, small)).toBe(false);
    expect(await allowSearch({ userId: null, ip: "5.6.7.8" }, small)).toBe(true);
  });

  it("relève le budget par défaut pour absorber la frappe en direct", () => {
    expect(SEARCH_RATE_LIMIT).toEqual({ limit: 240, windowSeconds: 60 });
  });
});
