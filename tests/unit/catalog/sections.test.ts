import { describe, expect, it } from "vitest";
import { letterSections, sectionLetter } from "@/lib/catalog/sections";

describe("sections par lettre", () => {
  it("ignore la ponctuation, les accents et la hamza, et range les chiffres sous #", () => {
    expect(["éa", "(Intro) Yamma", "3la nar", "أمل", "إج", "آه", "…"].map(sectionLetter)).toEqual(["E", "I", "#", "ا", "ا", "ا", "#"]);
  });

  it("prend le titre de la langue de l'interface, l'autre à défaut", () => {
    const items = [
      { titleAr: "سيدي منصور", titleLatin: "Sidi Mansour" },
      { titleAr: null, titleLatin: "Sidna" },
      { titleAr: "يا ليلة", titleLatin: null },
    ];
    expect(letterSections(items, "fr").map((s) => [s.letter, s.items.length])).toEqual([["S", 2], ["ي", 1]]);
    expect(letterSections(items, "ar").map((s) => s.letter)).toEqual(["س", "S", "ي"]);
  });
});
