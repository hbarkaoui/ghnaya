// Dashboard d'admin, lot 3 : lignes du journal sur les artistes, lues défensivement dans `details`.
import { createTranslator } from "next-intl";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { JournalEntry } from "@/components/admin/JournalEntry";
import type { AdminEventRow } from "@/lib/admin/events";
import fr from "../../../messages/fr.json";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr",
  getTranslations: async (namespace: "admin") => createTranslator({ locale: "fr", messages: fr, namespace }),
}));

const ID = "11111111-1111-4111-8111-111111111111";

async function render(event: Pick<AdminEventRow, "action" | "details"> & Partial<AdminEventRow>) {
  const stream = await renderToReadableStream(
    await JournalEntry({
      locale: "fr",
      event: {
        id: "e",
        createdAt: new Date("2026-12-04T10:00:00Z"),
        via: "dashboard",
        actorName: "Admin",
        targetType: "artist",
        targetId: ID,
        targetName: "Saber",
        ...event,
      },
    }),
  );
  await stream.allReady;
  const html = await new Response(stream).text();
  return { html, text: html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") };
}

describe("JournalEntry, artistes", () => {
  it("renommage : lien vers l'artiste, noms avant et après, pas de ligne de rôles", async () => {
    const { html, text } = await render({
      action: "artist_renamed",
      details: { before: { nameAr: "صابر", nameLatin: "Saber" }, after: { nameAr: null, nameLatin: "Zied" }, collisions: [] },
    });
    expect(html).toContain(`href="/admin/artistes/${ID}"`);
    expect(text).toContain("Artiste renommé");
    expect(text).toMatch(/Avant : +صابر · Saber +— après : +Zied/);
    expect(text).not.toContain("Rôles");
    expect(text).not.toContain("doublon");
  });

  it("alias", async () => {
    const { text } = await render({ action: "artist_alias_added", details: { alias: "Amir" } });
    expect(text).toMatch(/Alias : +Amir/);
  });

  it("fusion : artiste absorbé, chansons déplacées, doublons probables", async () => {
    const { text } = await render({
      action: "artists_merged",
      details: { mergedName: "Saber Rebai", count: 2, collisions: ["x"] },
    });
    expect(text).toMatch(/Absorbé : +Saber Rebai/);
    expect(text).toContain("2 chansons déplacées");
    expect(text).toContain("1 doublon probable");
  });

  it("des détails illisibles ne cassent rien", async () => {
    const { text } = await render({
      action: "artist_renamed",
      targetName: null,
      details: { before: "x", after: null, collisions: "x" },
    });
    expect(text).toContain("Cible introuvable");
    expect(text).not.toContain("Avant");
    expect(text).not.toContain("doublon");
  });
});
