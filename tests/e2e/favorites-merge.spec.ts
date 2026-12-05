import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { signIn } from "./support/signIn";

const DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://ghanni:ghanni@localhost:5433/ghanni_test";
const ADMIN = "fusion-e2e@example.com";
const STAMP = Date.now();
const ARTIST = { id: randomUUID(), name: `Parcours Fadhila ${STAMP}` };
const TITLE = `Parcours Doublon ${STAMP}`;
// Deux versions d'un même titre : identifiants croissants, pour que « Version 1 » soit toujours la première.
const [ONE, TWO] = [randomUUID(), randomUUID()].sort();
const VERSIONS = [
  { id: ONE, lyrics: "الكلمات الأولى", key: "un" },
  { id: TWO, lyrics: "الكلمات الثانية", key: "deux" },
];

async function withClient(run: (client: Client) => Promise<unknown>) {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    await run(client);
  } finally {
    await client.end();
  }
}

test("le cœur met une chanson dans les favoris, première des playlists", async ({ page }) => {
  await signIn(page, "favoris@example.com", "/playlists");
  // La playlist existe dès l'inscription, même vide ; l'accueil ne la montre pas encore.
  await expect(page.getByRole("link", { name: "Favoris", exact: true })).toBeVisible();
  await expect(page.getByText("Pas encore de playlist personnelle")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Vos playlists" })).toHaveCount(0);

  await page.goto("/recherche?q=habaytak");
  await page.getByRole("button", { name: /Ajouter .*Habaytak.* aux favoris/ }).click();
  await expect(page.getByRole("button", { name: /Retirer .*Habaytak.* des favoris/ })).toBeVisible();

  // La fiche montre le même état.
  await page.getByRole("link", { name: /Habaytak/ }).first().click();
  await expect(page.getByRole("button", { name: "Retirer des favoris" })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: /^Favoris/ })).toBeVisible();

  await page.goto("/playlists");
  await page.getByRole("link", { name: "Favoris", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Favoris" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Habaytak/ })).toBeVisible();
  // Ni renommée, ni supprimée ; « Terminer » ramène à la playlist.
  await page.getByRole("link", { name: "Modifier" }).click();
  await expect(page.getByRole("button", { name: "Terminer" }).first()).toBeVisible();
  await expect(page.getByLabel("Nom de la playlist")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Supprimer la playlist" })).toHaveCount(0);
  await page.getByRole("button", { name: "Terminer" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Favoris" })).toBeVisible();

  await page.getByRole("link", { name: /Habaytak/ }).click();
  await page.goto("/recherche?q=habaytak");
  await page.getByRole("button", { name: /Retirer .*Habaytak.* des favoris/ }).click();
  await expect(page.getByRole("button", { name: /Ajouter .*Habaytak.* aux favoris/ })).toBeVisible();
});

test("un visiteur qui touche le cœur est mené à la connexion", async ({ page }) => {
  await page.goto("/recherche?q=habaytak");
  await page.getByRole("link", { name: /Ajouter .*Habaytak.* aux favoris/ }).click();
  await expect(page).toHaveURL(/\/connexion\?retour=/);
});

test.describe("fusion des doublons", () => {
  test.beforeAll(async () => {
    await withClient(async (client) => {
      await client.query("INSERT INTO artists (id, name_latin, identity_key, search_latin) VALUES ($1, $2, $3, $3)", [
        ARTIST.id,
        ARTIST.name,
        ARTIST.name.toLowerCase(),
      ]);
      for (const version of VERSIONS) {
        await client.query(
          `INSERT INTO songs (id, title_latin, lyrics, dialect, source, dedupe_key, search_latin)
           VALUES ($1, $2, $3, 'tn', 'lrclib', $4, $5)`,
          [version.id, TITLE, version.lyrics, `${version.key}-${STAMP}|doublon`, TITLE.toLowerCase()],
        );
        await client.query("INSERT INTO song_artists (song_id, artist_id, role, position) VALUES ($1, $2, 'main', 0)", [
          version.id,
          ARTIST.id,
        ]);
      }
    });
  });

  // Les autres parcours attendent le catalogue de départ et leur propre journal.
  test.afterAll(async () => {
    await withClient(async (client) => {
      const me = "(SELECT id FROM users WHERE email = $1)";
      await client.query(`DELETE FROM admin_events WHERE actor_id = ${me}`, [ADMIN]);
      await client.query("DELETE FROM users WHERE email = $1", [ADMIN]);
      await client.query("DELETE FROM playlist_items WHERE song_id = ANY($1)", [[ONE, TWO]]);
      await client.query("UPDATE songs SET merged_into_id = NULL WHERE id = ANY($1)", [[ONE, TWO]]);
      await client.query("DELETE FROM songs WHERE id = ANY($1)", [[ONE, TWO]]);
      await client.query("DELETE FROM artists WHERE id = $1", [ARTIST.id]);
    });
  });

  test("un admin compare deux versions, garde la seconde ; favoris et ancienne adresse suivent", async ({ page }) => {
    await signIn(page, ADMIN, `/chanson/${ONE}`);
    execSync(`pnpm user:role ${ADMIN} --role admin`, { env: { ...process.env, DATABASE_URL } });
    await page.getByRole("button", { name: "Ajouter aux favoris" }).click();
    await expect(page.getByRole("button", { name: "Retirer des favoris" })).toBeVisible();

    await page.goto("/admin/chansons");
    await page.getByRole("link", { name: /Doublons probables/ }).click();
    await expect(page).toHaveURL(/\/admin\/chansons\/doublons$/);
    const group = page.getByRole("main").getByRole("listitem").filter({ hasText: ARTIST.name }).first();
    await group.getByRole("link", { name: /Comparer et fusionner/ }).click();

    const first = page.getByRole("region", { name: "Version 1" });
    const second = page.getByRole("region", { name: "Version 2" });
    await expect(first).toContainText("الكلمات الأولى");
    await expect(second).toContainText("الكلمات الثانية");
    // Sur téléphone, les versions s'empilent sans déborder ; sur PC, elles sont côte à côte.
    expect(await page.locator("main").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1280, height: 800 });
    expect((await first.boundingBox())!.y).toBe((await second.boundingBox())!.y);

    await second.getByRole("button", { name: "Garder celle-ci" }).click();
    await page.getByRole("button", { name: "Confirmer la fusion" }).click();
    await expect(page).toHaveURL(/\/admin\/chansons\/doublons/);
    await expect(page.getByText("Chansons fusionnées.")).toBeVisible();
    await expect(page.getByRole("main").getByText(ARTIST.name)).toHaveCount(0);

    await page.goto(`/chanson/${ONE}`);
    await expect(page).toHaveURL(new RegExp(`/chanson/${TWO}$`));
    await expect(page.getByRole("button", { name: "Retirer des favoris" })).toBeVisible();
    await page.goto(`/chanson/${ONE}/lecture`);
    await expect(page).toHaveURL(new RegExp(`/chanson/${TWO}/lecture$`));

    await page.goto("/admin/journal?cible=song");
    await expect(page.getByRole("list", { name: "Journal" }).getByRole("listitem").first()).toContainText("Chansons fusionnées");
  });
});
