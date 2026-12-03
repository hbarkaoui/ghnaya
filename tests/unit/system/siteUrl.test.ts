import { describe, expect, it } from "vitest";
import { siteUrl } from "@/lib/system/siteUrl";

describe("siteUrl", () => {
  it("lit l'adresse du site", () => {
    expect(siteUrl("https://ghnaya.example")?.href).toBe("https://ghnaya.example/");
    expect(siteUrl("http://localhost:3100")?.href).toBe("http://localhost:3100/");
  });

  // Sans schéma, « localhost:3000 » est une URL valide, mais de schéma « localhost: ».
  it.each([undefined, "", "pas une adresse", "ghnaya.example", "localhost:3000"])("%s : pas d'adresse, sans erreur", (raw) => {
    expect(siteUrl(raw)).toBeUndefined();
  });
});
