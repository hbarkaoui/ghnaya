import { describe, expect, it } from "vitest";
import { progressSegments, SEGMENTS_MAX } from "@/lib/reader/progress";

describe("progressSegments (spec § 7)", () => {
  it("un segment par chanson jusqu'à 20, une barre au-delà", () => {
    expect(SEGMENTS_MAX).toBe(20);
    expect(progressSegments(12)).toBe("segments");
    expect(progressSegments(20)).toBe("segments");
    expect(progressSegments(21)).toBe("bar");
  });
});
