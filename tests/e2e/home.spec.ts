import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

// Amira est membre des Jasmins (DEMO_MEMBERSHIPS), et aucun autre parcours ne touche à son compte ni aux playlists
// des Jasmins avant celui-ci. Leïla ne convient pas : clubs.spec.ts, lancé avant, la fait passer à Malouf Sfax.
// Sans date de séance dans la démonstration, la séance mise en avant est la plus récemment modifiée des Jasmins :
// « Séance du jeudi », 12 chansons.
test("un membre chante la séance mise en avant en un toucher", async ({ page }) => {
  await signIn(page, "amira@example.com", "/");
  // La carte est une région étiquetée par le nom de la playlist (aria-labelledby).
  const hero = page.getByRole("region", { name: "Séance du jeudi" });
  await expect(hero).toBeVisible();
  // Membre : « Voir la playlist », pas « Modifier ».
  await expect(hero.getByRole("link", { name: "Voir la playlist" })).toBeVisible();
  await expect(hero.getByRole("link", { name: "Modifier" })).toHaveCount(0);
  // Les autres séances du club, en pochettes.
  await expect(page.getByRole("region", { name: "Autres séances" }).getByRole("link", { name: /Soirée de printemps/ })).toBeVisible();

  await hero.getByRole("link", { name: "Plein écran" }).click();
  await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible();
});

test("un animateur modifie la séance mise en avant et peut en créer une", async ({ page }) => {
  await signIn(page, "sami@example.com", "/");
  const hero = page.getByRole("region", { name: "Séance du jeudi" });
  await expect(hero.getByRole("link", { name: "Modifier" })).toHaveAttribute("href", /^\/playlists\/[0-9a-f-]+\?edition=1$/);
  await expect(page.getByRole("link", { name: "Nouvelle séance" })).toHaveAttribute("href", "/clubs/les-jasmins#nouvelle-playlist");
});

test("la tuile « + Nouvelle séance » ouvre le formulaire de création sur la page du club, sans rechargement", async ({ page }) => {
  await signIn(page, "sami@example.com", "/");
  // Une marque posée sur la fenêtre disparaîtrait avec un rechargement complet : elle prouve la navigation côté client.
  await page.evaluate(() => Object.assign(window, { __sansRechargement: true }));
  await page.getByRole("link", { name: "Nouvelle séance" }).click();
  await page.waitForURL("**/clubs/les-jasmins#nouvelle-playlist");
  await expect(page.getByLabel("Nom de la playlist")).toBeVisible();
  expect(await page.evaluate(() => (window as { __sansRechargement?: boolean }).__sansRechargement)).toBe(true);
});

test("un visiteur découvre le projet, en français, et peut créer un compte", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Les paroles pour chanter ensemble" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Écrivez-la comme vous la dites",
    "De grandes lettres, rien autour",
    "Vos playlists, et celles de votre club",
    "iPhone, Android, iPad, PC",
    "Né pour les clubs de chant",
  ]);
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Créer un compte" })).toHaveCount(2);
  await expect(main.getByRole("link", { name: "Créer un compte" }).first()).toBeInViewport();
  await expect(main.getByRole("link", { name: "Créer un compte" }).first()).toHaveAttribute("href", "/connexion?retour=/&nouveau=1");
  await main.getByRole("link", { name: "sidi mansour" }).click();
  await expect(page).toHaveURL(/\/recherche\?q=sidi(\+|%20)mansour/);
});

test("toutes les images de la présentation se chargent", async ({ page }) => {
  await page.goto("/");
  const images = page.locator("main img");
  await expect(images).toHaveCount(9);
  for (const img of await images.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
  await expect(page.getByRole("img", { name: /PC, un iPad, un iPhone et un téléphone Android/ })).toBeVisible();
});

test("la présentation en arabe est en miroir et montre des captures arabes", async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: "locale", value: "ar", url: baseURL! }]);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1, name: "الكلمات لنغنّي معًا" })).toBeVisible();
  await expect(page.locator("main img").first()).toHaveAttribute("src", /lecteur-ar\.png/);
});

for (const [locale, signUp] of [["fr", "Créer un compte"], ["ar", "إنشاء حساب"]] as const) {
  test(`la présentation ne défile jamais horizontalement et montre « ${signUp} » (${locale})`, async ({ page, baseURL }) => {
    await page.context().addCookies([{ name: "locale", value: locale, url: baseURL! }]);
    const hero = page.getByRole("main").getByRole("link", { name: signUp }).first();
    // La page entière et la zone qui défile : un débordement de l'en-tête n'élargit pas #contenu, et inversement.
    const overflow = () =>
      page.locator("#contenu").evaluate((el) =>
        Math.max(...[el, document.documentElement].map((box) => box.scrollWidth - box.clientWidth)),
      );
    for (const width of [320, 390, 820, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      expect(await overflow(), `${width} px`).toBe(0);
      await expect(hero, `${width} px`).toBeInViewport({ ratio: 1 });
    }
    // Texte à 200 %, sur la plus petite largeur.
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/");
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    expect(await overflow(), "320 px, 200 %").toBe(0);
    // Le texte agrandi repousse le lien du contenu sous la ligne de flottaison : celui de l'en-tête reste visible.
    await expect(page.getByRole("banner").getByRole("link", { name: signUp }), "320 px, 200 %, en-tête").toBeInViewport({ ratio: 1 });
    // On défile ensuite jusqu'au lien du contenu : il doit tenir en largeur.
    await hero.scrollIntoViewIfNeeded();
    await expect(hero, "320 px, 200 %").toBeInViewport({ ratio: 1 });
  });
}

test("l'accueil visiteur a son aperçu de partage, un membre garde le titre du site", async ({ page, request }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Ghnaya · Paroles de chansons arabes et tunisiennes");
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(image).toMatch(/^http:\/\/localhost:3100\/landing\/partage-fr\.png$/);
  expect((await request.get(image!)).ok()).toBe(true);
  await signIn(page, "titre@example.com", "/");
  await expect(page).toHaveTitle("Ghnaya");
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
});

// Affiche de concert (spec § 10) : l'accueil visiteur a les mêmes couleurs quels que soient le mode et l'ambiance choisis.
const PAPER = "rgb(250, 241, 222)";
const INK = "rgb(23, 21, 28)";
for (const [appearance, scheme] of [
  ["soleil.light", "light"],
  ["soleil.dark", "dark"],
  ["sidi_bou_said.light", "light"],
  ["sidi_bou_said.dark", "dark"],
  ["sidi_bou_said.system", "dark"],
] as const) {
  test(`l'affiche garde ses couleurs (${appearance}, système ${scheme})`, async ({ page, baseURL }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.context().addCookies([{ name: "ghnaya-apparence", value: appearance, url: baseURL! }]);
    await page.goto("/");
    const background = (selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await background("main")).toBe(PAPER);
    expect(await background("header")).toBe(PAPER);
    const color = (selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).color);
    expect(await color("h1")).toBe(INK);
    expect(await color('header a[href="/recherche"]')).toBe(INK);
  });
}

test("la barre d'état prend le papier de l'affiche ; le pied de page de l'accueil n'a pas de lien « Apparence »", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#FAF1DE");
  const footer = page.getByTestId("visitor-footer");
  await expect(footer.getByRole("link", { name: "Conditions d'utilisation" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "Apparence" })).toHaveCount(0);
  await page.goto("/recherche");
  await expect(page.getByTestId("visitor-footer").getByRole("link", { name: "Apparence" })).toBeVisible();
});

test("en quittant l'affiche sans rechargement, la page reprend l'apparence choisie ; un membre garde la barre d'état du site", async ({ page }) => {
  const layoutThemeColors = [
    ["(prefers-color-scheme: light)", "#FAF7F2"],
    ["(prefers-color-scheme: dark)", "#0E0D12"],
  ];
  const themeColors = () =>
    page.locator('meta[name="theme-color"]').evaluateAll((metas) => metas.map((m) => [m.getAttribute("media"), m.getAttribute("content")]));
  await page.goto("/");
  await page.evaluate(() => Object.assign(window, { __sansRechargement: true }));
  await page.getByRole("banner").getByRole("link", { name: "Chercher" }).click();
  await page.waitForURL("**/recherche");
  expect(await page.evaluate(() => (window as { __sansRechargement?: boolean }).__sansRechargement)).toBe(true);
  await expect(page.locator("main")).not.toHaveAttribute("data-poster");
  await expect(page.locator("header")).not.toHaveAttribute("data-poster");
  await expect(page.getByTestId("visitor-footer").getByRole("link", { name: "Apparence" })).toBeVisible();
  await expect.poll(themeColors).toEqual(layoutThemeColors);

  await signIn(page, "affiche@example.com", "/");
  await expect.poll(themeColors).toEqual(layoutThemeColors);
});

test("les titres de l'affiche sont en capitales en français, jamais en arabe", async ({ page, baseURL }) => {
  const transform = () => page.locator("h1").evaluate((el) => getComputedStyle(el).textTransform);
  await page.goto("/");
  expect(await transform()).toBe("uppercase");
  await page.context().addCookies([{ name: "locale", value: "ar", url: baseURL! }]);
  await page.goto("/");
  expect(await transform()).toBe("none");
});
