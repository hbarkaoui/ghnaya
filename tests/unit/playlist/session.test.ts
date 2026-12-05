import { describe, expect, it } from "vitest";
import { capitalizeFirst, featuredSession, frenchClock, sessionWhen } from "@/lib/playlist/session";
import type { Playlist } from "@/types/catalog";

const playlist = (id: string, updatedAt: string, sessionAt: string | null = null): Playlist => ({
  id,
  name: id,
  club: { slug: "jasmins", name: "Les Jasmins" },
  ownerId: null,
  items: [],
  updatedAt,
  sessionAt,
  createdByName: null,
  isFavorites: false,
});

const NOW = new Date("2026-12-03T18:00:00Z");

describe("featuredSession (spec § 5.2)", () => {
  it("prend la prochaine séance datée", () => {
    const list = [
      playlist("lointaine", "2026-12-01T00:00:00Z", "2026-12-20T19:30:00Z"),
      playlist("proche", "2026-11-01T00:00:00Z", "2026-12-04T19:30:00Z"),
      playlist("récente", "2026-12-03T17:00:00Z"),
    ];
    expect(featuredSession(list, NOW)?.id).toBe("proche");
  });

  it("garde une séance commencée depuis moins de 3 h", () => {
    const list = [playlist("en cours", "2026-11-01T00:00:00Z", "2026-12-03T16:30:00Z"), playlist("demain", "2026-11-01T00:00:00Z", "2026-12-04T19:00:00Z")];
    expect(featuredSession(list, NOW)?.id).toBe("en cours");
  });

  it("ignore les séances passées depuis plus de 3 h, et prend alors la plus récemment modifiée", () => {
    const list = [playlist("passée", "2026-12-03T17:00:00Z", "2026-12-02T19:00:00Z"), playlist("modifiée", "2026-12-03T17:59:00Z")];
    expect(featuredSession(list, NOW)?.id).toBe("modifiée");
  });

  it("renvoie null sans playlist", () => {
    expect(featuredSession([], NOW)).toBeNull();
  });
});

describe("sessionWhen", () => {
  // Les comparaisons de jours se font dans le fuseau du processus : les tests fixent TZ=UTC (voir vitest.config.mts).
  it("dit « en cours » pendant 3 h après le début", () => {
    expect(sessionWhen(new Date("2026-12-03T16:00:00Z"), NOW)).toEqual({ kind: "live" });
  });

  it("dit « aujourd'hui », « demain », le jour de la semaine, puis la date", () => {
    expect(sessionWhen(new Date("2026-12-03T20:30:00Z"), NOW).kind).toBe("today");
    expect(sessionWhen(new Date("2026-12-04T20:30:00Z"), NOW).kind).toBe("tomorrow");
    expect(sessionWhen(new Date("2026-12-09T20:30:00Z"), NOW).kind).toBe("weekday");
    expect(sessionWhen(new Date("2026-12-10T20:30:00Z"), NOW).kind).toBe("date");
  });

  it("dit « passée » au-delà de 3 h", () => {
    expect(sessionWhen(new Date("2026-12-03T10:00:00Z"), NOW)).toEqual({ kind: "past" });
  });
});

describe("frenchClock (spec § 5.1 : « 20 h 30 »)", () => {
  const nbsp = "\u00a0";
  it("écrit l'heure à la française, avec des espaces insécables", () => {
    expect(frenchClock(new Date("2026-12-03T20:30:00Z"), "UTC")).toBe(`20${nbsp}h${nbsp}30`);
    expect(frenchClock(new Date("2026-12-03T09:05:00Z"), "UTC")).toBe(`9${nbsp}h${nbsp}05`);
    expect(frenchClock(new Date("2026-12-03T00:00:00Z"), "UTC")).toBe(`0${nbsp}h${nbsp}00`);
  });

  it("suit le fuseau donné", () => {
    expect(frenchClock(new Date("2026-12-03T19:30:00Z"), "Africa/Tunis")).toBe(`20${nbsp}h${nbsp}30`);
  });
});

describe("capitalizeFirst", () => {
  it("met une majuscule au jour en tête de ligne, et laisse l'arabe tel quel", () => {
    expect(capitalizeFirst("jeudi", "fr")).toBe("Jeudi");
    expect(capitalizeFirst("الخميس", "ar")).toBe("الخميس");
    expect(capitalizeFirst("", "fr")).toBe("");
  });
});
