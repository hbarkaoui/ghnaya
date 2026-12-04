// Dashboard d'admin, lot 1 : connexion de moins d'une heure pour les actions sensibles (spec 2026-12-04 § 4.3).
import { describe, expect, it } from "vitest";
import { isRecentSignIn } from "@/lib/admin/recentSignIn";

const NOW = new Date("2026-12-04T12:00:00Z");
const minutesAgo = (n: number) => new Date(NOW.getTime() - n * 60_000);

describe("isRecentSignIn", () => {
  it("accepte une session ouverte depuis 59 minutes", () => {
    expect(isRecentSignIn(minutesAgo(59), NOW)).toBe(true);
  });

  it("refuse à partir d'une heure", () => {
    expect(isRecentSignIn(minutesAgo(60), NOW)).toBe(false);
    expect(isRecentSignIn(minutesAgo(120), NOW)).toBe(false);
  });

  it("refuse sans session, ou avec une date illisible", () => {
    expect(isRecentSignIn(null, NOW)).toBe(false);
    expect(isRecentSignIn(new Date("?"), NOW)).toBe(false);
  });
});
