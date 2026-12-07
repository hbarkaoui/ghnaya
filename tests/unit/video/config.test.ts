import { describe, expect, it } from "vitest";
import { videoEnabled, videoProvider, videoProviderName } from "@/lib/video/config";

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;

describe("configuration de la vidéo", () => {
  it("choisit youtube avec une clé, factice en développement, rien en production sans clé", () => {
    expect(videoProviderName(env({ YOUTUBE_API_KEY: "k" }))).toBe("youtube");
    expect(videoProviderName(env({ NODE_ENV: "development" }))).toBe("fake");
    expect(videoProviderName(env({ NODE_ENV: "production" }))).toBe("none");
    expect(videoProvider(env({ NODE_ENV: "production" }))).toBeNull();
  });

  it("nomme la variable invalide, sans casser la fiche", () => {
    expect(() => videoProviderName(env({ VIDEO_PROVIDER: "vimeo" }))).toThrow(/VIDEO_PROVIDER/);
    expect(videoEnabled(env({ VIDEO_PROVIDER: "vimeo" }))).toBe(false);
    expect(videoEnabled(env({ VIDEO_PROVIDER: "fake" }))).toBe(true);
  });
});
