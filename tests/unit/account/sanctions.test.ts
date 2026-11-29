import { describe, expect, it } from "vitest";
import { parseSanctionArgs, REASON_MAX } from "@/lib/account/sanctions";

describe("parseSanctionArgs", () => {
  it("suspend avec un motif", () => {
    expect(parseSanctionArgs(["leila@example.com", "--motif", "  Spam répété. "])).toEqual({
      ok: true,
      email: "leila@example.com",
      action: "suspend",
      reason: "Spam répété.",
    });
  });

  it("ferme avec un motif, lève sans motif", () => {
    expect(parseSanctionArgs(["leila@example.com", "--fermer", "--motif", "Abus."])).toMatchObject({ ok: true, action: "close" });
    expect(parseSanctionArgs(["leila@example.com", "--lever"])).toEqual({ ok: true, email: "leila@example.com", action: "lift" });
  });

  it("refuse une suspension ou une fermeture sans motif, et un motif trop long", () => {
    expect(parseSanctionArgs(["leila@example.com"])).toMatchObject({ ok: false });
    expect(parseSanctionArgs(["leila@example.com", "--fermer"])).toMatchObject({ ok: false });
    expect(parseSanctionArgs(["leila@example.com", "--motif", "   "])).toMatchObject({ ok: false });
    expect(parseSanctionArgs(["leila@example.com", "--motif", "x".repeat(REASON_MAX + 1)])).toMatchObject({ ok: false });
  });

  it("refuse une adresse invalide, une option inconnue, un motif pour une levée", () => {
    expect(parseSanctionArgs([])).toMatchObject({ ok: false });
    expect(parseSanctionArgs(["pas-une-adresse", "--motif", "x"])).toMatchObject({ ok: false });
    expect(parseSanctionArgs(["leila@example.com", "--bannir"])).toMatchObject({ ok: false });
    expect(parseSanctionArgs(["leila@example.com", "--lever", "--motif", "x"])).toMatchObject({ ok: false });
  });
});
