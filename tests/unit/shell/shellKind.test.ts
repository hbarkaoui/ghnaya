import { describe, expect, it } from "vitest";
import { shellFor } from "@/components/shell/shellKind";

describe("shellFor", () => {
  it("choisit la coque d'après la session", () => {
    expect(shellFor(null)).toBe("visitor");
    expect(shellFor({ id: "u1" })).toBe("member");
  });
});
