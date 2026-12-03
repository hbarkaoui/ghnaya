import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DENSITY, SCREENS, screenSrc, shareSrc, type ScreenName } from "@/components/landing/screens";

/** Largeur et hauteur d'un PNG : octets 16 à 23, après la signature et l'en-tête IHDR. */
function size(src: string): [number, number] {
  const png = readFileSync(join(process.cwd(), "public", src));
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

describe("captures de la page de présentation", () => {
  for (const locale of ["fr", "ar"]) {
    for (const name of Object.keys(SCREENS) as ScreenName[]) {
      it(`${name} ${locale} a les dimensions attendues`, () => {
        const { width, height } = SCREENS[name];
        expect(size(screenSrc(name, locale))).toEqual([width * DENSITY, height * DENSITY]);
      });
    }
    it(`partage ${locale} mesure 1200 × 630`, () => {
      expect(size(shareSrc(locale))).toEqual([1200, 630]);
    });
  }
});
