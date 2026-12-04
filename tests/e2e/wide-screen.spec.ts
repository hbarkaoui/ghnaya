// Tablette et PC (spec refonte « Scène » § 5.4) : les pages de listes remplissent l'écran, en grilles.
import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { signIn } from "./support/signIn";

test.use({ ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } });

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
  const results = main.locator('section[aria-labelledby="search-count"] > ul > li');
  expect(await columns(results)).toBe(3);
  // La barre du haut est alignée sur le contenu.
  const logo = await box(page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Ghnaya" }));
  expect(Math.abs(logo.x - (await box(results.first())).x)).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 800, height: 1000 });
  expect(await columns(results)).toBe(2);
  await expectNoSideScroll(page);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/clubs/malouf-sfax");
  await page.getByRole("region", { name: "Vos séances" }).getByRole("link", { name: /Répétition malouf/ }).click();
  expect(await columns(page.locator("#playlist-songs ~ ol > li"))).toBe(2);
  await expectNoSideScroll(page);

  await page.goto("/moi");
  expect((await box(main.getByRole("list").first())).width).toBeLessThanOrEqual(640);
});
