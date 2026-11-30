import { describe, expect, it } from "vitest";
import {
  appearanceAttributes,
  DEFAULT_APPEARANCE,
  formatAppearanceCookie,
  parseAppearanceCookie,
  resolveAppearance,
} from "@/lib/appearance/appearance";

describe("parseAppearanceCookie", () => {
  it("lit l'ambiance et le mode", () => {
    expect(parseAppearanceCookie("sidi_bou_said.dark")).toEqual({ ambiance: "sidi_bou_said", mode: "dark" });
  });

  it("garde la partie valide et ignore le reste", () => {
    expect(parseAppearanceCookie("soleil.violet")).toEqual({ ambiance: "soleil" });
    expect(parseAppearanceCookie("x.light")).toEqual({ mode: "light" });
    expect(parseAppearanceCookie("n'importe quoi")).toEqual({});
    expect(parseAppearanceCookie(undefined)).toEqual({});
  });
});

describe("formatAppearanceCookie", () => {
  it("relit ce qu'il écrit", () => {
    const appearance = { ambiance: "sidi_bou_said", mode: "light" } as const;
    expect(parseAppearanceCookie(formatAppearanceCookie(appearance))).toEqual(appearance);
  });
});

describe("resolveAppearance (spec § 4.2)", () => {
  it("vaut Coucher de soleil, mode système, sans compte ni cookie", () => {
    expect(resolveAppearance(null, undefined)).toEqual(DEFAULT_APPEARANCE);
    expect(DEFAULT_APPEARANCE).toEqual({ ambiance: "soleil", mode: "system" });
  });

  it("prend le cookie pour un visiteur", () => {
    expect(resolveAppearance(null, "sidi_bou_said.dark")).toEqual({ ambiance: "sidi_bou_said", mode: "dark" });
  });

  it("préfère le compte au cookie, réglage par réglage", () => {
    const user = { ambiance: "soleil", colorMode: null } as const;
    expect(resolveAppearance(user, "sidi_bou_said.dark")).toEqual({ ambiance: "soleil", mode: "dark" });
  });
});

describe("appearanceAttributes", () => {
  it("n'écrit pas data-theme en mode système", () => {
    expect(appearanceAttributes({ ambiance: "soleil", mode: "system" })).toEqual({ "data-ambiance": "soleil" });
  });

  it("écrit data-theme en clair ou en sombre", () => {
    expect(appearanceAttributes({ ambiance: "sidi_bou_said", mode: "dark" })).toEqual({
      "data-ambiance": "sidi_bou_said",
      "data-theme": "dark",
    });
  });
});
