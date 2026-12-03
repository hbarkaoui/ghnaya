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
  await page.getByRole("link", { name: "Chanter" }).first().click();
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
