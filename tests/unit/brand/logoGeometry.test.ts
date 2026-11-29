import { describe, expect, it } from "vitest";
import { brandIconSvg, linesFor, LOGO_LINES, SMALL_LOGO_LINES } from "@/components/brand/logo-geometry";

/** Distance au centre (50, 50) du coin le plus éloigné d'une ligne, sur la grille de 100. */
const farthest = (lines: typeof LOGO_LINES) =>
  Math.max(...lines.map((l) => Math.hypot(l.w / 2, Math.max(Math.abs(l.y - 50), Math.abs(l.y + l.h - 50)))));

describe("géométrie du logo (spec § 3.6)", () => {
  it("cinq lignes en grand, trois en petit, une seule chantée, et c'est la plus longue", () => {
    for (const [lines, count] of [[LOGO_LINES, 5], [SMALL_LOGO_LINES, 3]] as const) {
      expect(lines).toHaveLength(count);
      const sung = lines.filter((l) => l.sung);
      expect(sung).toHaveLength(1);
      expect(sung[0].w).toBe(Math.max(...lines.map((l) => l.w)));
    }
  });

  it("passe à la version petite en dessous de 28 px", () => {
    expect(linesFor(27)).toBe(SMALL_LOGO_LINES);
    expect(linesFor(28)).toBe(LOGO_LINES);
  });

  it("reste dans la zone de sécurité de l'icône maskable (cercle de 80 %) à l'échelle 0,8", () => {
    expect(farthest(LOGO_LINES) * 0.8).toBeLessThanOrEqual(40);
  });
});

describe("brandIconSvg", () => {
  it("dessine la tuile au dégradé de marque et les lignes blanches", () => {
    const svg = brandIconSvg({ size: 512, scale: 1, radius: 112, simplified: false });
    expect(svg).toContain('rx="112"');
    expect(svg).toContain('stop-color="#FF6B4A"');
    expect(svg.match(/fill="#FFFFFF"/g)).toHaveLength(5);
  });

  it("dessine trois lignes en version simplifiée", () => {
    expect(brandIconSvg({ size: 32, scale: 1, radius: 7, simplified: true }).match(/fill="#FFFFFF"/g)).toHaveLength(3);
  });
});
