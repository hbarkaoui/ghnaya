// Tablette et PC (spec refonte « Scène » § 5.4) : les pages de listes remplissent l'écran, en grilles.
import { execSync } from "node:child_process";
import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { signIn } from "./support/signIn";

test.use({ ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } });

const DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://ghanni:ghanni@localhost:5433/ghanni_test";

const box = async (locator: Locator) => (await locator.boundingBox())!;

/** Nombre d'éléments sur la première ligne de la liste. */
async function columns(items: Locator): Promise<number> {
  await expect(items.first()).toBeVisible();
  const tops = await items.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  return tops.filter((top) => top === tops[0]).length;
}

/** La zone qui défile (main) ne déborde pas en largeur. */
async function expectNoSideScroll(page: Page) {
  expect(await page.locator("main").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
}

// Une seule connexion, avec un compte qu'aucun autre parcours n'ouvre (5 liens par adresse et par quart d'heure).
test("sur PC, l'accueil et les listes remplissent l'écran en grilles ; sur tablette, deux colonnes ; « Moi » reste étroit", async ({ page }) => {
  await signIn(page, "walid@example.com", "/");
  const main = page.getByRole("main");
  expect((await box(main.getByRole("region").first())).width).toBeGreaterThan(1000);
  await expectNoSideScroll(page);

  await page.goto("/recherche?q=oum+kalthoum");
  // Une section par lettre n'a parfois qu'une chanson : on compte les colonnes de la grille, pas les cartes.
  const grid = main.locator('section[aria-labelledby="search-count"] > ul');
  const tracks = () => grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  const results = grid.locator("li");
  await expect(results.first()).toBeVisible();
  expect(await tracks()).toBe(3);
  // La barre du haut est alignée sur le contenu.
  const logo = await box(page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Ghnaya" }));
  expect(Math.abs(logo.x - (await box(results.first())).x)).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 800, height: 1000 });
  expect(await tracks()).toBe(2);
  await expectNoSideScroll(page);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/clubs/malouf-sfax");
  await page.getByRole("region", { name: "Vos séances" }).getByRole("link", { name: /Répétition malouf/ }).click();
  expect(await columns(page.locator("#playlist-songs ~ ol > li"))).toBe(2);
  await expectNoSideScroll(page);

  await page.goto("/moi");
  expect((await box(main.getByRole("list").first())).width).toBeLessThanOrEqual(640);
});

/** Deux blocs côte à côte : le second commence après le premier, à sa hauteur. */
async function expectSideBySide(page: Page, first: Locator, second: Locator) {
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  const [a, b] = [await box(first), await box(second)];
  expect(b.x).toBeGreaterThanOrEqual(a.x + a.width);
  expect(b.y).toBeLessThan(a.y + a.height);
  await expectNoSideScroll(page);
}

test("sur PC, les fiches, les formulaires et les réglages passent sur deux colonnes ; sur tablette en portrait, une seule", async ({ page }) => {
  const email = "grand-ecran-e2e@example.com";
  await signIn(page, email, "/");
  execSync(`pnpm user:role ${email} --role admin`, { env: { ...process.env, DATABASE_URL } });
  const main = page.getByRole("main");

  await page.goto("/recherche?q=oum+kalthoum");
  await main.locator('section[aria-labelledby="search-count"] > ul > li a').first().click();
  await page.waitForURL("**/chanson/**");
  const songId = new URL(page.url()).pathname.split("/")[2];
  const actions = page.locator("#song-actions");
  const lyrics = page.locator('section[aria-labelledby="lyrics-title"]');
  await expectSideBySide(page, actions, lyrics);
  // La barre du retour est alignée sur le contenu.
  const back = await box(page.locator('main').locator("xpath=preceding-sibling::*").getByRole("link").or(page.locator('main').locator("xpath=preceding-sibling::*").getByRole("button")).first());
  expect(back.x).toBeLessThan((await box(actions)).x);

  await page.setViewportSize({ width: 800, height: 1000 });
  expect((await box(lyrics)).y).toBeGreaterThan((await box(actions)).y);
  expect((await box(lyrics)).width).toBeLessThanOrEqual(640);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto(`/contribuer/${songId}`);
  await expectSideBySide(page, page.locator("#champ-titre-ar"), page.locator("#champ-paroles"));
  await page.goto("/contribuer");
  await expectSideBySide(page, page.locator("#champ-titre-ar"), page.locator("#champ-paroles"));

  await page.goto(`/signaler/${songId}`);
  await expectSideBySide(page, page.locator('section[aria-labelledby="chanson-signalee"]'), main.locator("form"));

  await page.goto("/moi");
  const menus = main.getByRole("list");
  await expectSideBySide(page, menus.nth(0), menus.nth(1));

  await page.goto("/moi/compte");
  await expectSideBySide(page, page.locator('section[aria-labelledby="account-info"]'), page.locator('section[aria-labelledby="account-delete"]'));

  await page.goto("/moi/apparence");
  const groups = main.locator("fieldset");
  await expectSideBySide(page, groups.nth(0), groups.nth(1));

  await page.goto("/moderation/signalements");
  await main.locator('a[href^="/moderation/signalements/"]').first().click();
  await expectSideBySide(page, page.locator('section[aria-labelledby="details"]').locator(".."), main.locator("form").first());

  await page.goto("/moderation");
  await main.locator('ol a[href^="/moderation/"]').first().click();
  await page.waitForURL(/\/moderation\/[0-9a-f-]{36}/);
  expect((await box(page.locator('section[aria-labelledby="paroles"]'))).width).toBeGreaterThan(1000);
  await expectNoSideScroll(page);
});

test("sur PC, les membres, les réglages et l'édition d'une playlist de club passent sur deux colonnes", async ({ page }) => {
  // Mohamed, l'autre animateur : Sami est déjà beaucoup connecté (5 liens par adresse et par quart d'heure).
  await signIn(page, "mohamed@example.com", "/clubs/malouf-sfax/membres");
  await expectSideBySide(page, page.locator('section[aria-labelledby="invite-title"]'), page.locator('section[aria-labelledby="members-title"]'));
  await page.goto("/clubs/malouf-sfax/reglages");
  const invite = page.locator('section[aria-labelledby="settings-invite"]');
  await expectSideBySide(page, page.getByRole("main").locator("section").filter({ has: page.getByRole("textbox") }).first(), invite);

  await page.goto("/clubs/malouf-sfax");
  await page.getByRole("region", { name: "Vos séances" }).getByRole("link", { name: /Répétition malouf/ }).click();
  await page.waitForURL(/\/playlists\/[0-9a-f-]{36}/);
  await page.goto(`${new URL(page.url()).pathname}?edition=1`);
  await expectSideBySide(page, page.locator("#playlist-name"), page.locator('section[aria-labelledby="playlist-songs"]'));
});
