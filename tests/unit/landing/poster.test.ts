import { describe, expect, it } from "vitest";
import { POSTER } from "@/components/landing/poster";
import { contrastRatio } from "../a11y/support/contrast";

// Couples texte / fond de l'affiche (spec § 10) : tous au moins à 4,5:1, en clair comme en sombre puisque l'affiche ne change pas.
const PAIRS: [string, keyof typeof POSTER, keyof typeof POSTER][] = [
  ["encre sur papier (texte, en-tête, section 5)", "ink", "paper"],
  ["encre douce sur papier (texte secondaire, pied de page)", "inkSoft", "paper"],
  ["papier sur encre (bouton de l'en-tête, chapitre 2)", "paper", "ink"],
  ["blanc sur rouge (bouton principal, chapitre 1, section finale)", "white", "red"],
  ["rouge sur papier (« غناية », bord du bouton principal)", "red", "paper"],
  ["encre sur soleil (chapitre 3, bouton de la section finale)", "ink", "sun"],
  ["papier sur encre douce (survol du bouton de l'en-tête)", "paper", "inkSoft"],
  ["blanc sur rouge sombre (survol d'un exemple du chapitre 1)", "white", "redDark"],
  ["encre sur papier sombre (survol sur papier)", "ink", "paperDark"],
  ["vert sur vert pâle (confirmation de suppression du compte)", "success", "successBg"],
  ["encre sur soleil clair (survol du bouton de la section finale)", "ink", "sunLight"],
];

describe("couleurs de l'affiche", () => {
  for (const [label, text, background] of PAIRS) {
    it(`${label} : au moins 4,5:1`, () => {
      expect(contrastRatio(POSTER[text], POSTER[background])).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("garde les codes de la spec", () => {
    expect(POSTER).toMatchObject({ paper: "#FAF1DE", ink: "#17151C", inkSoft: "#48444F", red: "#B8371C", sun: "#F2B33D" });
  });
});
