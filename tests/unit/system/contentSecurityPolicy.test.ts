import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "@/lib/system/contentSecurityPolicy";

const directives = (policy: string) =>
  Object.fromEntries(policy.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1).join(" ")]));

describe("contentSecurityPolicy", () => {
  it("n'autorise que les scripts porteurs du nonce de la requête", () => {
    const d = directives(contentSecurityPolicy("abc123", false));
    expect(d["default-src"]).toBe("'self'");
    expect(d["script-src"]).toBe("'self' 'nonce-abc123' 'strict-dynamic'");
  });

  it("garde les protections posées depuis le plan 5", () => {
    const d = directives(contentSecurityPolicy("abc123", false));
    expect(d["frame-ancestors"]).toBe("'none'");
    expect(d["base-uri"]).toBe("'self'");
    expect(d["object-src"]).toBe("'none'");
  });

  it("n'ouvre les cadres qu'au lecteur YouTube sans cookies", () => {
    expect(directives(contentSecurityPolicy("abc123", false))["frame-src"]).toBe("https://www.youtube-nocookie.com");
  });

  it("n'ouvre eval qu'en développement, pour React", () => {
    expect(contentSecurityPolicy("abc123", false)).not.toContain("unsafe-eval");
    expect(directives(contentSecurityPolicy("abc123", true))["script-src"]).toContain("'unsafe-eval'");
  });
});
