// Dashboard d'administration, lot 3 (spec 2026-12-04 § 6) : un artiste de bout en bout sur PC (recherche, alias,
// renommage, fusion d'un doublon, journal, ancienne adresse), puis la liste et la fiche en arabe sur un téléphone.
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { devices, expect, test, type Page } from "@playwright/test";
import { Client } from "pg";
import { signIn } from "./support/signIn";

test.use({ ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } });

const DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://ghanni:ghanni@localhost:5433/ghanni_test";
const EMAIL = "artistes-e2e@example.com";

const STAMP = Date.now();
const KEPT = { id: randomUUID(), name: `Parcours Zeineb ${STAMP}` };
const DOUBLE = { id: randomUUID(), name: `Parcours Mongia ${STAMP}` };
const RENAMED = `Parcours Zaineb ${STAMP}`;
const ALIAS = `Parcours Zouzou ${STAMP}`;
// Le même titre importé sous les deux artistes : après la fusion, un doublon probable.
const SONGS = [
  { id: randomUUID(), artist: KEPT, title: "Mawel el bhar", titleKey: "mawel" },
  { id: randomUUID(), artist: DOUBLE, title: "Mawel el bhar", titleKey: "mawel" },
  { id: randomUUID(), artist: DOUBLE, title: "Nesma", titleKey: "nesma" },
];

async function withClient<T>(run: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

/** La zone qui défile (main) ne déborde pas en largeur. */
async function expectNoSideScroll(page: Page) {
  expect(await page.locator("main").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
}

test.beforeAll(async () => {
  await withClient(async (client) => {
    for (const { id, name } of [KEPT, DOUBLE]) {
      await client.query("INSERT INTO artists (id, name_latin, identity_key, search_latin) VALUES ($1, $2, $3, $3)", [
        id,
        name,
        name.toLowerCase(),
      ]);
    }
    for (const song of SONGS) {
      await client.query(
        `INSERT INTO songs (id, title_latin, lyrics, dialect, source, dedupe_key, search_latin)
         VALUES ($1, $2, 'يا ليل', 'tn', 'lrclib', $3, $4)`,
        [song.id, song.title, `${song.artist.name.toLowerCase()}|${song.titleKey}`, song.title.toLowerCase()],
      );
      await client.query("INSERT INTO song_artists (song_id, artist_id, role, position) VALUES ($1, $2, 'main', 0)", [
        song.id,
        song.artist.id,
      ]);
    }
  });
});

// Les autres parcours attendent le catalogue de départ et leur propre journal. Les redirections partent avec l'artiste.
test.afterAll(async () => {
  await withClient(async (client) => {
    const me = "(SELECT id FROM users WHERE email = $1)";
    await client.query(`DELETE FROM admin_events WHERE actor_id = ${me} OR target_id = ${me}`, [EMAIL]);
    await client.query("DELETE FROM users WHERE email = $1", [EMAIL]);
    await client.query("DELETE FROM songs WHERE id = ANY($1)", [SONGS.map((song) => song.id)]);
    await client.query("DELETE FROM artists WHERE id = ANY($1)", [[KEPT.id, DOUBLE.id]]);
  });
});

// Une seule connexion, avec un compte qu'aucun autre parcours n'ouvre (5 liens par adresse et par quart d'heure).
test("un admin ajoute un alias, renomme et fusionne un artiste et le retrouve au journal ; l'arabe tient sur un téléphone", async ({ page }) => {
  await signIn(page, EMAIL, "/");
  execSync(`pnpm user:role ${EMAIL} --role admin`, { env: { ...process.env, DATABASE_URL } });
  const main = page.getByRole("main");
  const done = (text: string) => main.getByRole("status").filter({ hasText: text });
  const fiche = `/admin/artistes/${KEPT.id}`;

  // La liste, filtrée sur son nom.
  await page.goto("/admin/comptes");
  await page.getByRole("link", { name: "Artistes", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/artistes$/);
  await page.getByRole("searchbox", { name: "Nom ou alias" }).fill(KEPT.name);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/[?&]q=Parcours/);
  const artistRows = page.getByRole("table", { name: "Artistes" }).getByRole("row");
  // La ligne des en-têtes, puis le seul artiste trouvé.
  await expect(artistRows).toHaveCount(2);
  await expectNoSideScroll(page);
  await artistRows.nth(1).getByRole("link", { name: KEPT.name }).click();
  await expect(page).toHaveURL(new RegExp(`${fiche}$`));

  // Alias.
  const aliases = page.getByRole("region", { name: "Alias", exact: true });
  await page.getByRole("textbox", { name: "Nouvel alias" }).fill(ALIAS);
  await page.getByRole("button", { name: "Ajouter l'alias" }).click();
  await expect(done("Alias ajouté.")).toBeVisible();
  await expect(aliases.getByRole("listitem").filter({ hasText: ALIAS })).toBeVisible();

  // Renommage : l'ancien nom devient un alias.
  await page.getByRole("textbox", { name: "Nom latin" }).fill(RENAMED);
  await page.getByRole("button", { name: "Enregistrer les noms" }).click();
  await expect(done("Renommé.")).toBeVisible();
  await expect(main.getByRole("heading", { level: 2 })).toContainText(RENAMED);
  await expect(aliases.getByRole("listitem").filter({ hasText: KEPT.name })).toBeVisible();

  // L'ancien nom porte une redirection : son retrait se confirme, sans ancienne adresse en jeu.
  const removeNamed = (name: string) => aliases.getByRole("button", { name: new RegExp(`^Retirer l'alias .*${name}`) });
  const warning = aliases.getByRole("group");
  await removeNamed(KEPT.name).click();
  await expect(warning).toContainText("pourra recréer l'ancien artiste");
  await expect(warning).not.toContainText("ancienne adresse");
  await warning.getByRole("button", { name: "Annuler" }).click();
  await expect(removeNamed(KEPT.name)).toBeFocused();

  // Fusion du doublon, depuis la fiche de l'artiste gardé.
  await page.getByRole("searchbox", { name: "Artiste à absorber : nom ou alias" }).fill(DOUBLE.name);
  await page.getByRole("button", { name: "Chercher" }).click();
  await page.getByRole("link", { name: new RegExp(`^Choisir .*${DOUBLE.name}`) }).click();
  const confirmation = page.getByRole("group", { name: "Fusionner ces deux artistes ?" });
  await expect(confirmation).toContainText(DOUBLE.name);
  await expect(confirmation).toContainText("2 chansons seront déplacées vers cet artiste.");
  await confirmation.getByRole("button", { name: "Fusionner définitivement" }).click();
  await expect(page.getByText("Artistes fusionnés.")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${fiche}$`));
  await expect(confirmation).toHaveCount(0);
  await expect(aliases.getByRole("listitem").filter({ hasText: DOUBLE.name })).toContainText("Issu d'une fusion");
  // Le nom absorbé garde aussi l'adresse de l'artiste disparu : la confirmation le dit.
  await removeNamed(DOUBLE.name).click();
  await expect(warning).toContainText("ancienne adresse");
  await warning.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByRole("region", { name: "Chansons", exact: true })).toContainText("3 chansons");
  const duplicates = page.getByRole("region", { name: "Doublons probables" });
  await expect(duplicates.getByRole("link", { name: "Mawel el bhar", exact: true })).toHaveCount(2);
  await expect(duplicates.getByRole("link", { name: /^Comparer et fusionner/ })).toHaveCount(1);
  await expectNoSideScroll(page);

  // Les chansons déplacées.
  await page.getByRole("link", { name: "Voir ses chansons" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/chansons\\?artiste=${KEPT.id}`));
  const songRows = page.getByRole("table", { name: "Chansons" }).getByRole("row");
  await expect(songRows).toHaveCount(4);
  await expect(songRows.filter({ hasText: "Nesma" })).toContainText(RENAMED);

  // Le journal, le plus récent en premier.
  await page.goto("/admin/journal?cible=artist");
  const entries = page.getByRole("list", { name: "Journal" }).getByRole("listitem").filter({ hasText: "artistes-e2e" });
  await expect(entries).toHaveCount(3);
  await expect(entries.nth(0)).toContainText("Artistes fusionnés");
  await expect(entries.nth(0)).toContainText(DOUBLE.name);
  await expect(entries.nth(0)).toContainText("2 chansons déplacées");
  await expect(entries.nth(0)).toContainText("1 doublon probable");
  await expect(entries.nth(0).getByRole("link", { name: RENAMED })).toHaveAttribute("href", fiche);
  await expect(entries.nth(1)).toContainText("Artiste renommé");
  await expect(entries.nth(1)).toContainText(KEPT.name);
  await expect(entries.nth(2)).toContainText("Alias ajouté");
  await expect(entries.nth(2)).toContainText(ALIAS);
  await expectNoSideScroll(page);

  // L'adresse de l'artiste absorbé mène à celui qui reste.
  await page.goto(`/artiste/${DOUBLE.id}`);
  await expect(page).toHaveURL(new RegExp(`/artiste/${KEPT.id}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(RENAMED);

  // En arabe, sur un téléphone : la liste, puis la fiche.
  await page.setViewportSize({ width: 375, height: 800 });
  await page.context().addCookies([{ name: "locale", value: "ar", url: new URL("/", page.url()).href }]);
  await page.goto(`/admin/artistes?q=${encodeURIComponent(RENAMED)}`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("table", { name: "الفنّانون" }).getByRole("row").nth(1)).toContainText(RENAMED);
  await expectNoSideScroll(page);
  await page.goto(fiche);
  await expect(page.getByRole("button", { name: "حفظ الاسمين" })).toBeVisible();
  await expect(page.getByRole("button", { name: "إضافة الاسم البديل" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "دمج فنّان آخر في هذا الفنّان" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "نسخ مكرّرة محتملة" })).toBeVisible();
  await expectNoSideScroll(page);
});
