import { describe, expect, it } from "vitest";
import { embedUrl, isPlayerError, parseYouTubeLink, videoQuery, youTubeMusicUrl } from "@/lib/video/link";

describe("parseYouTubeLink", () => {
  it.each([
    "https://www.youtube.com/watch?v=abcdefghijk",
    "https://youtube.com/watch?v=abcdefghijk&t=30",
    "https://m.youtube.com/watch?v=abcdefghijk",
    "https://music.youtube.com/watch?v=abcdefghijk&list=x",
    "  https://youtu.be/abcdefghijk?si=x  ",
  ])("lit %s", (link) => expect(parseYouTubeLink(link)).toBe("abcdefghijk"));

  it.each([
    "",
    "abcdefghijk",
    "https://exemple.com/watch?v=abcdefghijk",
    "https://youtube.com.exemple.com/watch?v=abcdefghijk",
    "javascript:alert(1)",
    "https://www.youtube.com/watch?v=trop-court",
    "https://www.youtube.com/playlist?list=abcdefghijk",
  ])("refuse %s", (link) => expect(parseYouTubeLink(link)).toBeNull());
});

describe("adresses et requête", () => {
  it("construit le lecteur sans cookies et la recherche YouTube Music", () => {
    expect(embedUrl("abcdefghijk")).toBe("https://www.youtube-nocookie.com/embed/abcdefghijk?enablejsapi=1");
    expect(youTubeMusicUrl("a b&c")).toBe("https://music.youtube.com/search?q=a%20b%26c");
  });

  it("cherche le titre arabe, sinon latin, avec le premier artiste", () => {
    const artists = [{ id: "1", nameAr: "فيروز", nameLatin: "Fairuz", role: "main" as const }];
    expect(videoQuery({ titleAr: "يسعد صباحك", titleLatin: "Yesed", artists })).toBe("يسعد صباحك فيروز");
    expect(videoQuery({ titleAr: null, titleLatin: "Yesed", artists: [] })).toBe("Yesed");
  });
});

describe("isPlayerError", () => {
  it("reconnaît l'erreur du lecteur et ignore le reste", () => {
    expect(isPlayerError('{"event":"onError","info":150}')).toBe(true);
    expect([isPlayerError('{"event":"onReady"}'), isPlayerError("null"), isPlayerError("x"), isPlayerError({})]).toEqual([false, false, false, false]);
  });
});
