// Dashboard d'admin, lot 3 : l'adresse publique d'un artiste absorbé (spec 2026-12-04 § 6.3).
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ArtistPage from "@/app/artiste/[id]/page";
import { mergeArtists } from "@/lib/admin/artists";
import { upsertArtist } from "@/lib/catalog/artists";
import { db } from "@/lib/db/client";
import { importSong, insertUser } from "./factories";
import { resetDb } from "./helpers";

// La page lit la langue pour trier ses chansons, avant de savoir si l'artiste existe.
vi.mock("next-intl/server", () => ({ getLocale: async () => "fr", getTranslations: async () => (key: string) => key }));

const open = (id: string, page?: string) =>
  ArtistPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve(page ? { page } : {}) });

describe("/artiste/[id] sans artiste à montrer", () => {
  beforeEach(resetDb);

  it("renvoie vers l'artiste qui l'a absorbé, à la même page, sans redirection permanente", async () => {
    const actor = { via: "dashboard" as const, actorId: (await insertUser({ globalRole: "admin" })).id };
    const a = await upsertArtist(db, { nameLatin: "Saber Al Robaii" });
    const b = await upsertArtist(db, { nameLatin: "Saber Rebai" });
    await importSong([b], "Sidi Mansour");
    await mergeArtists(db, actor, { keepId: a.id, mergedId: b.id });

    await expect(open(b.id)).rejects.toMatchObject({ digest: `NEXT_REDIRECT;replace;/artiste/${a.id};307;` });
    await expect(open(b.id, "2")).rejects.toMatchObject({ digest: `NEXT_REDIRECT;replace;/artiste/${a.id}?page=2;307;` });
  });

  it("reste introuvable pour un identifiant inconnu ou mal formé", async () => {
    for (const id of [randomUUID(), "a-saber"]) {
      await expect(open(id)).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    }
  });
});
