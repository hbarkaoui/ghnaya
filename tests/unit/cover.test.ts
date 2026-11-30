import { describe, expect, it } from "vitest";
import { clubInitial, coverInitial, coverStyle, hashName } from "@/components/ui/cover";

const NAMES = [
  "Les Jasmins",
  "Malouf Sfax",
  "Chorale du Bardo",
  "نادي الياسمين",
  "Nghanniw",
  "Club des Voix de Carthage",
  "Les Amis du Malouf",
  "أصوات المدينة",
  "Sidi Bou Saïd Chante",
  "Tarab Paris",
];

describe("hashName", () => {
  it("ignore la casse, les espaces superflus et la forme Unicode", () => {
    expect(hashName("Les Jasmins")).toBe(hashName("  les   JASMINS "));
    expect(hashName("Saïd")).toBe(hashName("Saïd"));
  });
});

describe("coverStyle", () => {
  it("est déterministe : le même nom donne toujours la même pochette", () => {
    for (const name of NAMES) expect(coverStyle(name)).toEqual(coverStyle(name));
  });

  it("varie sur 10 noms : au moins 3 dégradés différents", () => {
    expect(new Set(NAMES.map((n) => coverStyle(n).gradient)).size).toBeGreaterThanOrEqual(3);
  });

  it("ne produit que des dégradés de 1 à 5", () => {
    for (const name of NAMES) expect([1, 2, 3, 4, 5]).toContain(coverStyle(name).gradient);
  });
});

describe("coverInitial", () => {
  it("préfère la première lettre arabe significative", () => {
    expect(coverInitial("Les Jasmins · نادي الياسمين")).toBe("ي");
    expect(coverInitial("إرادة الحياة")).toBe("إ");
  });

  it("prend l'initiale latine quand le nom n'a pas d'arabe", () => {
    expect(coverInitial("Séance du jeudi")).toBe("S");
    expect(coverInitial("Les Jasmins")).toBe("J");
  });
});

describe("clubInitial", () => {
  it("saute les mots génériques et l'article arabe", () => {
    expect(clubInitial("Les Jasmins")).toBe("J");
    expect(clubInitial("Club des Voix de Carthage")).toBe("V");
    expect(clubInitial("Chorale du Bardo")).toBe("B");
    expect(clubInitial("نادي الياسمين")).toBe("ي");
    expect(clubInitial("أصوات المدينة")).toBe("أ");
  });

  it("met en majuscule et ne renvoie jamais une chaîne vide", () => {
    expect(clubInitial("tarab paris")).toBe("T");
    expect(clubInitial("Club")).toBe("C");
    expect(clubInitial("   ")).toBe("·");
  });
});
