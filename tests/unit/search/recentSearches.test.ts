import { describe, expect, it } from "vitest";
import { pushRecent, RECENT_MAX } from "@/lib/search/recent";

describe("pushRecent", () => {
  it("met la requête en tête, sans doublon (casse et espaces ignorés)", () => {
    expect(pushRecent(["ya lalla", "3la nar"], "  3LA NAR ")).toEqual(["3LA NAR", "ya lalla"]);
  });

  it("garde 5 recherches au plus", () => {
    expect(pushRecent(["a1", "a2", "a3", "a4", "a5"], "b1")).toEqual(["b1", "a1", "a2", "a3", "a4"]);
    expect(RECENT_MAX).toBe(5);
  });

  it("ignore une requête vide", () => {
    expect(pushRecent(["x"], "   ")).toEqual(["x"]);
  });

  it("ignore une requête de moins de 2 lettres (trop courte pour une recherche)", () => {
    expect(pushRecent(["ya lalla"], "a")).toEqual(["ya lalla"]);
    expect(pushRecent(["ya lalla"], " ع ")).toEqual(["ya lalla"]);
    expect(pushRecent(["ya lalla"], "a!")).toEqual(["ya lalla"]);
    expect(pushRecent([], "3la")).toEqual(["3la"]);
    expect(pushRecent([], "يا")).toEqual(["يا"]);
  });
});
