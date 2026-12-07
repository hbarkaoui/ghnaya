import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

for (const path of ["/clubs", "/playlists", "/moi", "/moi/compte"]) {
  test(`${path} renvoie un visiteur à la connexion, avec le retour`, async ({ page }) => {
    await page.goto(path);
    await page.waitForURL((url) => url.pathname === "/connexion" && url.searchParams.get("retour") === path);
  });
}

test("sans compte : les paroles sont lisibles, le plein écran mène à la création de compte, puis y ramène", async ({ page }) => {
  await page.goto("/recherche?q=habaytak");
  await page.getByRole("link", { name: /^حبيتك بالصيف/ }).first().click();
  await expect(page.getByTestId("lyrics")).toBeVisible();
  const song = new URL(page.url()).pathname;
  await page.getByRole("link", { name: "Plein écran" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Créez votre compte" })).toBeVisible();
  expect(new URL(page.url()).searchParams.get("retour")).toBe(`${song}/lecture`);

  await page.goto(`${song}/lecture`);
  await page.waitForURL((url) => url.pathname === "/connexion");
  await signIn(page, "plein-ecran@example.com", `${song}/lecture`);
  await expect(page.getByTestId("lyrics")).toBeVisible();
});

test("une chanson introuvable reste une 404 en plein écran", async ({ page }) => {
  const response = await page.goto("/chanson/00000000-0000-4000-8000-000000000000/lecture");
  expect(response?.status()).toBe(404);
});

test("après suppression du compte, l'accueil le confirme", async ({ page }) => {
  await page.goto("/?compte=supprime");
  await expect(page.getByRole("status").filter({ hasText: "Votre compte a été supprimé" })).toBeVisible();
});

test("l'apparence et les pages légales ramènent un visiteur à l'accueil", async ({ page }) => {
  for (const path of ["/moi/apparence", "/a-propos/conditions", "/a-propos/confidentialite", "/a-propos/droits"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "Retour" })).toHaveAttribute("href", "/");
  }
});

test("sans compte : en-tête et pied de page, aucune barre d'onglets ; après connexion, la barre d'onglets", async ({ page }) => {
  for (const path of ["/", "/recherche", "/a-propos/droits", "/adresse-inconnue"]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(0);
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "Créer un compte" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Chercher" })).toHaveAttribute("href", "/recherche");
    await expect(page.getByTestId("visitor-footer").getByRole("link", { name: "Conditions d'utilisation" })).toBeVisible();
  }
  await page.goto("/recherche?q=sidi");
  await expect(page.getByRole("banner").getByRole("link", { name: "Créer un compte" })).toHaveAttribute(
    "href",
    "/connexion?retour=/recherche%3Fq%3Dsidi&nouveau=1",
  );
  await signIn(page, "coque@example.com", "/");
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
  await expect(page.getByTestId("visitor-footer")).toHaveCount(0);
});

test("l'en-tête visiteur tient à 320 px, texte à 200 % compris", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/recherche");
  for (const size of ["100%", "200%"]) {
    await page.addStyleTag({ content: `html { font-size: ${size} !important; }` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await expect(page.getByRole("banner").getByRole("link", { name: "Créer un compte" })).toBeInViewport({ ratio: 1 });
  }
});

test("les pages ouvertes le restent sans compte", async ({ page }) => {
  await page.goto("/rejoindre/nghw5ntz7a");
  await expect(page.getByRole("heading", { level: 1, name: "Nghanniw" })).toBeVisible();
  await page.goto("/recherche?q=habaytak");
  const song = await page.locator('main a[href^="/chanson/"]').first().getAttribute("href");
  await page.goto(`/signaler/${song!.split("/")[2]}`);
  await expect(page).toHaveURL(/\/signaler\//);
});

test("ni en-tête ni pied de page visiteur à la connexion ; depuis l'accueil, le retour ignore les paramètres", async ({ page }) => {
  await page.goto("/?x=1");
  const signUp = page.getByRole("banner").getByRole("link", { name: "Créer un compte" });
  await expect(signUp).toHaveAttribute("href", "/connexion?retour=/&nouveau=1");
  await page.goto("/connexion");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(signUp).toHaveCount(0);
  await expect(page.getByTestId("visitor-footer")).toHaveCount(0);
});
