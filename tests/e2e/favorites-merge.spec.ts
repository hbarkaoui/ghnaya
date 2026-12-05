import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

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
